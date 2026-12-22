// The credential issuer (server only). Builds the investor's leaf from the
// residence country a KYC check verified and the commitment Poseidon(secret)
// the browser sent, then adds it to the gate's on-chain Merkle tree with the
// platform key. It never sees the secret, so it can't prove for the investor.
//
// Identity deduplication is performed off-chain via a keyed HMAC-SHA-256
// `DedupStore` (`DVDND_DEDUP_HMAC_KEY`) using a `pending -> issued` reservation
// state machine. No document hashes are ever written to the public Stellar ledger.

import "server-only";
import { sc } from "./chain";
import { CONTRACTS } from "./config";
import {
  computeDedupToken,
  getDefaultDedupStore,
  MIN_HMAC_KEY_BYTES,
  type Claim,
  type DedupStore,
} from "./dedup-store";
import { isoNumeric } from "./iso3166";
import { invoke, Keypair, keypairSigner, type Signer } from "./stellar";
import { BLOCKED_COUNTRIES, FR_MODULUS, leafFromCommitment } from "./zk";

export type { Claim, DedupStore } from "./dedup-store";

const CREDENTIAL_LIFETIME = 365 * 86400;

export class IssueError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly ineligible = false,
    /** Refused as a US resident (who can still invest as an accredited investor), not a sanctioned country. */
    public readonly us = false,
  ) {
    super(message);
  }
}

export type Issued = { index: number; hash: string; leaf: string; country: number; expiry: number };

export interface IssueCredentialOptions {
  /** Override the default off-chain deduplication store (e.g. Postgres/KV in production or InMemory in tests). */
  dedupStore?: DedupStore;
  /** Override `DVDND_DEDUP_HMAC_KEY` (primarily for testing). */
  hmacKey?: string;
  /** Override the platform signer (primarily for testing). */
  signer?: Signer;
  /** Override the Soroban `invoke` call (primarily for testing). */
  invokeContract?: typeof invoke;
  /** Override the current unix timestamp in seconds (primarily for testing). */
  nowSec?: number;
}

function platform(): Signer {
  const secret = process.env.DVDND_ADMIN_SECRET;
  if (!secret) throw new IssueError("The credential issuer is not configured.", 500);
  return keypairSigner(Keypair.fromSecret(secret));
}

function resolveHmacKey(override?: string): string {
  const key = (override ?? process.env.DVDND_DEDUP_HMAC_KEY ?? "").trim();
  if (!key || Buffer.byteLength(key, "utf8") < MIN_HMAC_KEY_BYTES) {
    throw new IssueError("The credential issuer deduplication key is not configured.", 500);
  }
  return key;
}

export function parseCommitment(value: unknown): bigint {
  let c: bigint;
  try {
    c = BigInt(typeof value === "string" ? value : "");
  } catch {
    throw new IssueError("Invalid commitment.", 400);
  }
  if (c <= 0n || c >= FR_MODULUS) throw new IssueError("Invalid commitment.", 400);
  return c;
}

/** ISO numeric code for a country given as numeric, alpha-2 or alpha-3. */
export function countryCode(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? isoNumeric(value) : null;
  if (!n || !Number.isInteger(n)) throw new IssueError("Unknown country of residence.", 422);
  return n;
}

/**
 * Adds the investor's credential leaf on-chain.
 *
 * When `claim` is supplied, enforces one credential per verified identity using
 * keyed off-chain HMAC-SHA-256 deduplication (`pending -> issued`), releasing
 * the pending reservation automatically if `add_credential` fails.
 */
export async function issueCredential(
  country: number,
  commitment: bigint,
  claim?: Claim,
  options: IssueCredentialOptions = {},
): Promise<Issued> {
  if (country === 840) {
    throw new IssueError("US residents can't hold a Reg S credential; invest as an accredited investor instead.", 403, true, true);
  }
  if (BLOCKED_COUNTRIES.includes(country)) {
    throw new IssueError("dvdnd isn't available to residents of this country.", 403, true);
  }

  const issuer = options.signer ?? platform();
  const invokeFn = options.invokeContract ?? invoke;
  const now = options.nowSec ?? Math.floor(Date.now() / 1000);
  const store = claim ? (options.dedupStore ?? getDefaultDedupStore()) : null;
  let token: string | null = null;
  let reservationId: string | null = null;

  if (claim && store) {
    const hmacKey = resolveHmacKey(options.hmacKey);
    token = computeDedupToken(claim, hmacKey);
    const reservation = await store.reserve(token, now);
    if (reservation.outcome === "duplicate") {
      if (reservation.status === "pending") {
        throw new IssueError("A credential issuance for this identity is already in progress. Try again shortly.", 409);
      }
      throw new IssueError("This identity already has a dvdnd credential.", 409);
    }
    reservationId = reservation.reservationId;
  }

  const expiry = now + CREDENTIAL_LIFETIME;
  const leaf = await leafFromCommitment(country, expiry, commitment);
  let res: Awaited<ReturnType<typeof invokeFn>>;
  try {
    res = await invokeFn(issuer, CONTRACTS.gate, "add_credential", [sc.u256(leaf)]);
  } catch (e) {
    // Release the pending reservation so a failed on-chain call never locks out an eligible investor.
    if (token && reservationId && store) {
      await store.release(token, reservationId).catch(() => {});
    }
    throw e;
  }

  // Once add_credential succeeds on-chain, never release the reservation if markIssued fails.
  if (token && reservationId && store) {
    await store.markIssued(token, reservationId, now);
  }
  return { index: Number(res.returnValue), hash: res.hash, leaf: leaf.toString(), country, expiry };
}
