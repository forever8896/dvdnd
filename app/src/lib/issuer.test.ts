import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTRACTS } from "./config";
import {
  computeDedupToken,
  FileDedupStore,
  getDefaultDedupStore,
  InMemoryDedupStore,
  type Claim,
} from "./dedup-store";
import { issueCredential, IssueError } from "./issuer";
import * as stellar from "./stellar";
import {
  clearStoredCredential,
  credentialStorageKey,
  readStoredCredential,
  writeStoredCredential,
  type KeyValueStorage,
} from "./witness-storage";
import type { Credential } from "./zk";

const TEST_SIGNER: stellar.Signer = {
  kind: "demo",
  label: "test-issuer",
  publicKey: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
  sign: async (tx) => tx,
};

const TEST_KEY = "test-hmac-key-32-bytes-minimum-value-123456";
const OTHER_KEY = "different-hmac-key-32-bytes-minimum-value-99";
const SAMPLE_CLAIM: Claim = { source: "didit", id: "DEU:T22000129" };
const SAMPLE_COMMITMENT = 123456789n;

const tempDirs: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("off-chain HMAC deduplication (#66)", () => {
  it("computes deterministic keyed HMAC-SHA-256 tokens without exposing raw IDs", () => {
    const a = computeDedupToken(SAMPLE_CLAIM, TEST_KEY);
    const b = computeDedupToken(SAMPLE_CLAIM, TEST_KEY);
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain("T22000129");
    expect(a).not.toContain("DEU");
  });

  it("produces completely different tokens for different HMAC keys", () => {
    const a = computeDedupToken(SAMPLE_CLAIM, TEST_KEY);
    const b = computeDedupToken(SAMPLE_CLAIM, OTHER_KEY);
    expect(a).not.toBe(b);
  });

  it("rejects empty or short (< 32 byte) HMAC keys", () => {
    expect(() => computeDedupToken(SAMPLE_CLAIM, "   ")).toThrow(/DVDND_DEDUP_HMAC_KEY/);
    expect(() => computeDedupToken(SAMPLE_CLAIM, "too-short-key")).toThrow(/at least 32 bytes/);
  });

  it("fails closed on mainnet when DVDND_DEDUP_STORE_PATH is not configured", () => {
    const prev = process.env.DVDND_DEDUP_STORE_PATH;
    delete process.env.DVDND_DEDUP_STORE_PATH;
    try {
      expect(() => getDefaultDedupStore(false)).toThrow(/mainnet/i);
      expect(getDefaultDedupStore(true)).toBeInstanceOf(InMemoryDedupStore);
    } finally {
      if (prev !== undefined) process.env.DVDND_DEDUP_STORE_PATH = prev;
    }
  });

  it("fails closed with 500 when DVDND_DEDUP_HMAC_KEY is not configured for a claimed issuance", async () => {
    const prev = process.env.DVDND_DEDUP_HMAC_KEY;
    delete process.env.DVDND_DEDUP_HMAC_KEY;
    try {
      const store = new InMemoryDedupStore();
      const invokeMock = vi.fn();
      await expect(
        issueCredential(276, SAMPLE_COMMITMENT, SAMPLE_CLAIM, {
          dedupStore: store,
          signer: TEST_SIGNER,
          invokeContract: invokeMock as unknown as typeof stellar.invoke,
        }),
      ).rejects.toMatchObject({ status: 500 });
      expect(invokeMock).not.toHaveBeenCalled();
    } finally {
      if (prev !== undefined) process.env.DVDND_DEDUP_HMAC_KEY = prev;
    }
  });

  it("transitions pending -> issued, blocks duplicates, and never executes Stellar manageData", async () => {
    const classicSpy = vi.spyOn(stellar, "classic");
    const loadAccountSpy = vi.spyOn(stellar.horizon, "loadAccount");
    const store = new InMemoryDedupStore();
    const invokeMock = vi.fn<typeof stellar.invoke>(async () => ({
      hash: "txhash-issued-1",
      returnValue: 7,
    }));

    const issued = await issueCredential(276, SAMPLE_COMMITMENT, SAMPLE_CLAIM, {
      dedupStore: store,
      hmacKey: TEST_KEY,
      signer: TEST_SIGNER,
      invokeContract: invokeMock as unknown as typeof stellar.invoke,
      nowSec: 1_750_000_000,
    });

    expect(issued.index).toBe(7);
    expect(issued.hash).toBe("txhash-issued-1");
    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock.mock.calls[0]?.[1]).toBe(CONTRACTS.gate);
    expect(invokeMock.mock.calls[0]?.[2]).toBe("add_credential");

    // Zero on-chain manageData or Horizon account-data lookups.
    expect(classicSpy).not.toHaveBeenCalled();
    expect(loadAccountSpy).not.toHaveBeenCalled();
    const issuerSource = readFileSync(new URL("./issuer.ts", import.meta.url), "utf8");
    expect(issuerSource).not.toContain("manageData");

    const token = computeDedupToken(SAMPLE_CLAIM, TEST_KEY);
    const stored = await store.get(token, 1_750_000_000);
    expect(stored?.status).toBe("issued");
    // Data minimization: off-chain dedup records never store Merkle leaves or on-chain tx hashes.
    expect(stored).not.toHaveProperty("leaf");
    expect(stored).not.toHaveProperty("txHash");

    // Second issuance for the same identity is rejected with 409.
    await expect(
      issueCredential(276, SAMPLE_COMMITMENT + 1n, SAMPLE_CLAIM, {
        dedupStore: store,
        hmacKey: TEST_KEY,
        signer: TEST_SIGNER,
        invokeContract: invokeMock as unknown as typeof stellar.invoke,
        nowSec: 1_750_000_010,
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof IssueError && err.status === 409);
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });

  it("releases the pending reservation when add_credential fails so the investor can retry", async () => {
    const store = new InMemoryDedupStore();
    let attempt = 0;
    const invokeMock = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) {
        throw new Error("RPC timeout during add_credential");
      }
      return { hash: "txhash-retry-ok", returnValue: 12 };
    });

    await expect(
      issueCredential(276, SAMPLE_COMMITMENT, SAMPLE_CLAIM, {
        dedupStore: store,
        hmacKey: TEST_KEY,
        signer: TEST_SIGNER,
        invokeContract: invokeMock as unknown as typeof stellar.invoke,
        nowSec: 1_750_000_000,
      }),
    ).rejects.toThrow(/RPC timeout/);

    const token = computeDedupToken(SAMPLE_CLAIM, TEST_KEY);
    expect(await store.get(token, 1_750_000_001)).toBeUndefined();

    // Retry succeeds cleanly without locking out the investor.
    const issued = await issueCredential(276, SAMPLE_COMMITMENT, SAMPLE_CLAIM, {
      dedupStore: store,
      hmacKey: TEST_KEY,
      signer: TEST_SIGNER,
      invokeContract: invokeMock as unknown as typeof stellar.invoke,
      nowSec: 1_750_000_005,
    });
    expect(issued.index).toBe(12);
    expect((await store.get(token, 1_750_000_005))?.status).toBe("issued");
  });

  it("does NOT release the reservation if markIssued fails after add_credential succeeds on-chain", async () => {
    const store = new InMemoryDedupStore();
    const releaseSpy = vi.spyOn(store, "release");
    vi.spyOn(store, "markIssued").mockRejectedValueOnce(new Error("transient store write error"));
    const invokeMock = vi.fn<typeof stellar.invoke>(async () => ({
      hash: "txhash-committed-onchain",
      returnValue: 21,
    }));

    await expect(
      issueCredential(276, SAMPLE_COMMITMENT, SAMPLE_CLAIM, {
        dedupStore: store,
        hmacKey: TEST_KEY,
        signer: TEST_SIGNER,
        invokeContract: invokeMock as unknown as typeof stellar.invoke,
        nowSec: 1_750_000_000,
      }),
    ).rejects.toThrow(/transient store write error/);

    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(releaseSpy).not.toHaveBeenCalled();

    // Reservation remains intact so a second credential cannot be minted for the same identity.
    const token = computeDedupToken(SAMPLE_CLAIM, TEST_KEY);
    expect((await store.get(token, 1_750_000_001))?.status).toBe("pending");
    await expect(
      issueCredential(276, SAMPLE_COMMITMENT + 1n, SAMPLE_CLAIM, {
        dedupStore: store,
        hmacKey: TEST_KEY,
        signer: TEST_SIGNER,
        invokeContract: invokeMock as unknown as typeof stellar.invoke,
        nowSec: 1_750_000_002,
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof IssueError && err.status === 409);
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });

  it("blocks concurrent in-flight pending reservations and reclaims stale pending records after TTL", async () => {
    const store = new InMemoryDedupStore({ pendingTtlSeconds: 60 });
    const token = computeDedupToken(SAMPLE_CLAIM, TEST_KEY);

    const first = await store.reserve(token, 1000);
    expect(first.outcome).toBe("reserved");

    // Concurrent attempt while pending is rejected as duplicate(pending).
    const concurrent = await store.reserve(token, 1010);
    expect(concurrent).toEqual({ outcome: "duplicate", status: "pending" });

    // After pending TTL expires (e.g. process crashed), reservation can be reclaimed.
    const reclaimed = await store.reserve(token, 1061);
    expect(reclaimed.outcome).toBe("reserved");
  });

  it("persists issued records across FileDedupStore reloads and supports explicit erasure", async () => {
    const dir = mkdtempSync(join(tmpdir(), "dvdnd-dedup-"));
    tempDirs.push(dir);
    const filePath = join(dir, "dedup.json");

    const storeA = new FileDedupStore(filePath);
    const token = computeDedupToken(SAMPLE_CLAIM, TEST_KEY);
    const res = await storeA.reserve(token, 1_750_000_000);
    if (res.outcome !== "reserved") throw new Error("expected reserved");
    await storeA.markIssued(token, res.reservationId, 1_750_000_001);

    // Reloading in a new FileDedupStore sees the issued record and rejects duplicates.
    const storeB = new FileDedupStore(filePath);
    expect(await storeB.reserve(token, 1_750_000_010)).toEqual({ outcome: "duplicate", status: "issued" });

    // File on disk contains only the keyed HMAC token, never raw IDs or chain links.
    const raw = readFileSync(filePath, "utf8");
    expect(raw).toContain(token);
    expect(raw).not.toContain("T22000129");
    expect(raw).not.toContain("txHash");
    expect(raw).not.toContain("leaf");

    // GDPR Art. 17 erasure deletes the token permanently across reloads.
    expect(await storeB.erase(token)).toBe(true);
    const storeC = new FileDedupStore(filePath);
    expect(await storeC.get(token, 1_750_000_020)).toBeUndefined();
  });

  it("serializes concurrent FileDedupStore.reserve calls without losing records or double-reserving", async () => {
    const dir = mkdtempSync(join(tmpdir(), "dvdnd-dedup-race-"));
    tempDirs.push(dir);
    const filePath = join(dir, "dedup.json");

    const store = new FileDedupStore(filePath);
    const sameToken = computeDedupToken(SAMPLE_CLAIM, TEST_KEY);
    const [r1, r2] = await Promise.all([
      store.reserve(sameToken, 1_750_000_000),
      store.reserve(sameToken, 1_750_000_000),
    ]);

    const outcomes = [r1.outcome, r2.outcome].sort();
    expect(outcomes).toEqual(["duplicate", "reserved"]);

    const otherA = computeDedupToken({ source: "didit", id: "FRA:A11111111" }, TEST_KEY);
    const otherB = computeDedupToken({ source: "didit", id: "ESP:B22222222" }, TEST_KEY);
    const [ra, rb] = await Promise.all([
      store.reserve(otherA, 1_750_000_001),
      store.reserve(otherB, 1_750_000_001),
    ]);
    expect(ra.outcome).toBe("reserved");
    expect(rb.outcome).toBe("reserved");

    // Reloading from disk confirms all three tokens were durably persisted without clobbering.
    const reloaded = new FileDedupStore(filePath);
    expect((await reloaded.get(sameToken, 1_750_000_002))?.status).toBe("pending");
    expect((await reloaded.get(otherA, 1_750_000_002))?.status).toBe("pending");
    expect((await reloaded.get(otherB, 1_750_000_002))?.status).toBe("pending");
  });
});

describe("browser witness storage clearing (#66)", () => {
  function memoryStorage(): KeyValueStorage {
    const map = new Map<string, string>();
    return {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
      removeItem: (k) => {
        map.delete(k);
      },
    };
  }

  it("stores and immediately removes the private witness and kycSession on clear", () => {
    const storage = memoryStorage();
    const pk = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
    const cred: Credential = {
      country: 276,
      expiry: 1_800_000_000,
      secret: "999999999999999",
      leaf: "1234567890",
      index: 3,
      kycSession: "11111111-2222-3333-4444-555555555555",
    };

    expect(writeStoredCredential(storage, pk, cred)).toBe(true);
    expect(readStoredCredential(storage, pk)).toEqual(cred);

    expect(clearStoredCredential(storage, pk)).toBe(true);
    expect(readStoredCredential(storage, pk)).toBeNull();
    expect(storage.getItem(credentialStorageKey(pk))).toBeNull();
  });
});
