// Off-chain keyed HMAC-SHA-256 deduplication store (server only).
//
// Replaces the legacy public Stellar `manageData` `didit:<sha256>` entry, which
// exposed an unsalted hash of low-entropy ID document numbers on an immutable
// public ledger (EDPB Guidelines 02/2025 v2.0, para. 52).
//
// Security, retention & erasure semantics:
// - Identifiers are keyed with `HMAC-SHA-256(DVDND_DEDUP_HMAC_KEY, "${source}:${id}")`
//   requiring at least 32 bytes of key material, so neither raw document numbers
//   nor brute-forceable unsalted hashes are stored.
// - Data minimization: records store only the keyed HMAC token, state, reservation
//   UUID, and timestamps — never raw PII, Merkle leaves, or on-chain tx hashes.
// - Reservations follow a `pending -> issued` state machine with a short pending TTL
//   (default 5 minutes). If `add_credential` fails or the process crashes mid-flight,
//   the pending reservation is released or automatically expires so an eligible
//   investor is never permanently locked out.
// - Issued records carry an explicit `expiresAt` aligned with the 365-day credential
//   lifetime and are purged once expired. Individual subjects can be erased via
//   `store.erase(token)` (GDPR Art. 17), and rotating/destroying `DVDND_DEDUP_HMAC_KEY`
//   cryptographically shreds the entire table at once.
// - Production deployments on mainnet fail closed if no durable store is configured
//   and should implement `DedupStore` on durable shared storage (e.g. Postgres with
//   `UNIQUE (token)` + `INSERT ... ON CONFLICT`, or Redis/KV using `SET key value NX EX`).

import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { IS_TESTNET } from "./config";

/** An identity a credential is claimed for: the provider and its stable id for the person. */
export type Claim = { source: "didit"; id: string };

export type DedupStatus = "pending" | "issued";

export interface DedupRecord {
  token: string;
  status: DedupStatus;
  reservationId: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

export type ReserveResult =
  | { outcome: "reserved"; reservationId: string }
  | { outcome: "duplicate"; status: DedupStatus };

export interface DedupStoreOptions {
  /** Seconds before an unconfirmed `pending` reservation can be reclaimed after a crash. */
  pendingTtlSeconds?: number;
  /** Retention window for `issued` records (defaults to 365 days, matching credential expiry). */
  retentionSeconds?: number;
}

export interface DedupStore {
  reserve(token: string, nowSec?: number): Promise<ReserveResult>;
  markIssued(token: string, reservationId: string, nowSec?: number): Promise<void>;
  release(token: string, reservationId: string): Promise<void>;
  erase(token: string): Promise<boolean>;
  get(token: string, nowSec?: number): Promise<DedupRecord | undefined>;
}

export const DEFAULT_PENDING_TTL_SECONDS = 5 * 60;
export const DEFAULT_RETENTION_SECONDS = 365 * 86400;
export const MIN_HMAC_KEY_BYTES = 32;

/**
 * Computes a deterministic, keyed HMAC-SHA-256 deduplication token for an identity claim.
 * Requires at least 32 bytes of key material and never returns or embeds raw IDs.
 */
export function computeDedupToken(claim: Claim, hmacKey: string): string {
  const key = hmacKey.trim();
  if (!key) {
    throw new Error("DVDND_DEDUP_HMAC_KEY must be a non-empty secret.");
  }
  if (Buffer.byteLength(key, "utf8") < MIN_HMAC_KEY_BYTES) {
    throw new Error(`DVDND_DEDUP_HMAC_KEY must be at least ${MIN_HMAC_KEY_BYTES} bytes.`);
  }
  const normalizedId = claim.id.trim();
  if (!normalizedId) {
    throw new Error("Claim identifier must be non-empty.");
  }
  return createHmac("sha256", key).update(`${claim.source}:${normalizedId}`, "utf8").digest("hex");
}

function nowSeconds(override?: number): number {
  return override ?? Math.floor(Date.now() / 1000);
}

/**
 * In-memory `DedupStore` adapter suitable for unit tests and single-process local dev.
 */
export class InMemoryDedupStore implements DedupStore {
  protected readonly records = new Map<string, DedupRecord>();
  protected readonly pendingTtlSeconds: number;
  protected readonly retentionSeconds: number;

  constructor(options: DedupStoreOptions = {}) {
    this.pendingTtlSeconds = options.pendingTtlSeconds ?? DEFAULT_PENDING_TTL_SECONDS;
    this.retentionSeconds = options.retentionSeconds ?? DEFAULT_RETENTION_SECONDS;
  }

  protected pruneExpired(now: number): void {
    for (const [token, rec] of this.records.entries()) {
      if (rec.expiresAt <= now) {
        this.records.delete(token);
      }
    }
  }

  protected reserveSync(token: string, nowSec?: number): ReserveResult {
    const now = nowSeconds(nowSec);
    this.pruneExpired(now);
    const existing = this.records.get(token);
    if (existing) {
      return { outcome: "duplicate", status: existing.status };
    }
    const reservationId = randomUUID();
    this.records.set(token, {
      token,
      status: "pending",
      reservationId,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + this.pendingTtlSeconds,
    });
    return { outcome: "reserved", reservationId };
  }

  protected markIssuedSync(token: string, reservationId: string, nowSec?: number): void {
    const now = nowSeconds(nowSec);
    const existing = this.records.get(token);
    if (!existing) {
      throw new Error("Cannot mark an unreserved deduplication token as issued.");
    }
    if (existing.reservationId !== reservationId) {
      throw new Error("Reservation ID mismatch when marking deduplication token as issued.");
    }
    this.records.set(token, {
      token: existing.token,
      status: "issued",
      reservationId: existing.reservationId,
      createdAt: existing.createdAt,
      updatedAt: now,
      expiresAt: now + this.retentionSeconds,
    });
  }

  protected releaseSync(token: string, reservationId: string): void {
    const existing = this.records.get(token);
    if (!existing) return;
    if (existing.status === "pending" && existing.reservationId === reservationId) {
      this.records.delete(token);
    }
  }

  protected eraseSync(token: string): boolean {
    return this.records.delete(token);
  }

  protected getSync(token: string, nowSec?: number): DedupRecord | undefined {
    const now = nowSeconds(nowSec);
    this.pruneExpired(now);
    const rec = this.records.get(token);
    return rec ? { ...rec } : undefined;
  }

  async reserve(token: string, nowSec?: number): Promise<ReserveResult> {
    return this.reserveSync(token, nowSec);
  }

  async markIssued(token: string, reservationId: string, nowSec?: number): Promise<void> {
    this.markIssuedSync(token, reservationId, nowSec);
  }

  async release(token: string, reservationId: string): Promise<void> {
    this.releaseSync(token, reservationId);
  }

  async erase(token: string): Promise<boolean> {
    return this.eraseSync(token);
  }

  async get(token: string, nowSec?: number): Promise<DedupRecord | undefined> {
    return this.getSync(token, nowSec);
  }
}

/**
 * Atomic JSON file-backed `DedupStore` adapter for single-node deployments.
 *
 * All read-modify-write transitions execute synchronously with zero microtask
 * yields between disk load and atomic rename, serialized behind an in-process
 * promise mutex so concurrent requests cannot interleave or clobber records.
 *
 * For multi-instance production deployments, replace with a Postgres or KV/Redis
 * implementation of `DedupStore` using atomic unique constraints / `SET NX`.
 */
export class FileDedupStore extends InMemoryDedupStore {
  private mutex: Promise<void> = Promise.resolve();

  constructor(
    private readonly filePath: string,
    options: DedupStoreOptions = {},
  ) {
    super(options);
    this.loadFromDisk();
  }

  private runSerialized<T>(fn: () => T): Promise<T> {
    const next = this.mutex.then(fn, fn);
    this.mutex = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private loadFromDisk(): void {
    try {
      const raw = readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as { records?: DedupRecord[] };
      this.records.clear();
      for (const rec of parsed.records ?? []) {
        if (rec && typeof rec.token === "string") {
          this.records.set(rec.token, {
            token: rec.token,
            status: rec.status,
            reservationId: rec.reservationId,
            createdAt: rec.createdAt,
            updatedAt: rec.updatedAt,
            expiresAt: rec.expiresAt,
          });
        }
      }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== "ENOENT") {
        throw err;
      }
    }
  }

  private persistToDisk(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.${randomUUID()}.tmp`;
    const payload = JSON.stringify({ version: 1, records: Array.from(this.records.values()) }, null, 2) + "\n";
    writeFileSync(tmp, payload, { encoding: "utf8", mode: 0o600 });
    renameSync(tmp, this.filePath);
  }

  override reserve(token: string, nowSec?: number): Promise<ReserveResult> {
    return this.runSerialized(() => {
      this.loadFromDisk();
      const res = this.reserveSync(token, nowSec);
      this.persistToDisk();
      return res;
    });
  }

  override markIssued(token: string, reservationId: string, nowSec?: number): Promise<void> {
    return this.runSerialized(() => {
      this.loadFromDisk();
      this.markIssuedSync(token, reservationId, nowSec);
      this.persistToDisk();
    });
  }

  override release(token: string, reservationId: string): Promise<void> {
    return this.runSerialized(() => {
      this.loadFromDisk();
      this.releaseSync(token, reservationId);
      this.persistToDisk();
    });
  }

  override erase(token: string): Promise<boolean> {
    return this.runSerialized(() => {
      this.loadFromDisk();
      const deleted = this.eraseSync(token);
      if (deleted) this.persistToDisk();
      return deleted;
    });
  }

  override get(token: string, nowSec?: number): Promise<DedupRecord | undefined> {
    return this.runSerialized(() => {
      this.loadFromDisk();
      return this.getSync(token, nowSec);
    });
  }
}

let cachedDefaultStore: { path: string | null; isTestnet: boolean; store: DedupStore } | null = null;

/**
 * Resolves the process-level default deduplication store:
 * - If `DVDND_DEDUP_STORE_PATH` is set, uses `FileDedupStore` at that path.
 * - On mainnet (`!isTestnet`), fails closed when no durable store is configured.
 * - On testnet/dev, falls back to an `InMemoryDedupStore`.
 */
export function getDefaultDedupStore(isTestnet: boolean = IS_TESTNET): DedupStore {
  const configuredPath = process.env.DVDND_DEDUP_STORE_PATH?.trim() || null;
  if (!configuredPath && !isTestnet) {
    throw new Error(
      "DVDND_DEDUP_STORE_PATH (or a durable DedupStore adapter) must be configured on mainnet.",
    );
  }
  if (
    cachedDefaultStore &&
    cachedDefaultStore.path === configuredPath &&
    cachedDefaultStore.isTestnet === isTestnet
  ) {
    return cachedDefaultStore.store;
  }
  const store: DedupStore = configuredPath ? new FileDedupStore(configuredPath) : new InMemoryDedupStore();
  cachedDefaultStore = { path: configuredPath, isTestnet, store };
  return store;
}
