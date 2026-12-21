// Read model for a raise's compliance console: who holds the share token (and
// whether they're frozen), and the audit log of compliance actions. Both come
// from Horizon, which keeps full history, rather than the RPC's week of events.

import { StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";
import { eligibleUntil, parseUnits, position, type Raise } from "./chain";
import { CONTRACTS, NETWORK } from "./config";
import { read } from "./stellar";

export type Holder = {
  account: string;
  /** Tokens in the wallet, in units (can be clawed back). */
  wallet: bigint;
  /** Tokens locked in the dividend vault, in units. */
  locked: bigint;
  /** The trustline is authorized; a frozen holder can't send or receive. */
  authorized: boolean;
  /** Unix seconds the holder's residence proof lasts until; 0 if they never proved residence. */
  eligibleUntil: number;
};

export type ComplianceEntry = {
  action: "freeze" | "unfreeze" | "clawback" | "handover";
  holder?: string;
  /** Tokens clawed back, in units. */
  amount?: bigint;
  reason?: string;
  by: string;
  at: string;
  hash: string;
};

export const AUDIT_LOG_MAX_PAGES = 10;
const HORIZON_PAGE_SIZE = 200;

export type AuditLogResult = {
  events: ComplianceEntry[];
  /** True when at least one queried account hit Horizon's page cap with older operations remaining. */
  truncated: boolean;
  /** Deduplicated accounts whose Horizon history was scanned (including discovered transfer agents). */
  accounts: string[];
  /** Queried accounts whose Horizon history was truncated at the page cap. */
  truncatedAccounts: string[];
};

type HorizonPage<T> = { _embedded?: { records: T[] }; _links?: { next?: { href: string } } };

async function probeHasMore(nextUrl: string): Promise<boolean> {
  let probeUrl = nextUrl;
  try {
    const parsed = new URL(nextUrl);
    parsed.searchParams.set("limit", "1");
    probeUrl = parsed.toString();
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }
  const res = await fetch(probeUrl);
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Horizon request failed (${res.status})`);
  const body = (await res.json()) as HorizonPage<unknown>;
  return (body._embedded?.records?.length ?? 0) > 0;
}

async function pages<T>(first: string, limit = 50): Promise<{ records: T[]; truncated: boolean }> {
  const out: T[] = [];
  let url: string | null = first;
  for (let i = 0; url && i < limit; i++) {
    const res = await fetch(url);
    if (res.status === 404) return { records: out, truncated: false };
    if (!res.ok) throw new Error(`Horizon request failed (${res.status})`);
    const body = (await res.json()) as HorizonPage<T>;
    const records = body._embedded?.records ?? [];
    out.push(...records);
    const nextHref = body._links?.next?.href ?? null;
    url = records.length >= HORIZON_PAGE_SIZE && nextHref && nextHref !== url ? nextHref : null;
  }
  const truncated = url ? await probeHasMore(url) : false;
  return { records: out, truncated };
}

/** The share token's classic asset, from its Stellar Asset Contract ("CODE:ISSUER"). */
export async function shareAsset(token: string) {
  const [code, issuer] = String(await read<string>(token, "name")).split(":");
  return { code: code!, issuer: issuer! };
}

/** Every account with a trustline to the raise's share token, and the token's classic asset ("CODE:ISSUER"). */
export async function holders(raise: Raise): Promise<{ asset: string; holders: Holder[] }> {
  const { code, issuer } = await shareAsset(raise.token);
  type Account = { account_id: string; balances: { asset_code?: string; asset_issuer?: string; balance: string; is_authorized?: boolean }[] };
  const { records: accounts } = await pages<Account>(`${NETWORK.horizonUrl}/accounts?asset=${code}:${issuer}&limit=${HORIZON_PAGE_SIZE}`);
  return {
    asset: `${code}:${issuer}`,
    holders: await Promise.all(
      accounts.map(async (a) => {
        const line = a.balances.find((b) => b.asset_code === code && b.asset_issuer === issuer)!;
        const [pos, until] = await Promise.all([position(raise.token, a.account_id), eligibleUntil(a.account_id)]);
        return {
          account: a.account_id,
          wallet: parseUnits(line.balance),
          locked: pos.active + pos.pending,
          authorized: Boolean(line.is_authorized),
          eligibleUntil: until,
        };
      }),
    ),
  };
}

const ACTIONS: Record<string, ComplianceEntry["action"]> = {
  freeze_holder: "freeze",
  unfreeze_holder: "unfreeze",
  clawback: "clawback",
  set_raise_compliance: "handover",
};

function isQueryableAccount(value: unknown): value is string {
  return typeof value === "string" && StrKey.isValidEd25519PublicKey(value);
}

const NUMERIC_OP_ID = /^\d+$/;

function compareCollected(a: { entry: ComplianceEntry; opId?: string }, b: { entry: ComplianceEntry; opId?: string }): number {
  const byTime = b.entry.at.localeCompare(a.entry.at);
  if (byTime !== 0) return byTime;
  const aId = a.opId ?? "";
  const bId = b.opId ?? "";
  if (NUMERIC_OP_ID.test(aId) && NUMERIC_OP_ID.test(bId)) {
    const aNum = BigInt(aId);
    const bNum = BigInt(bId);
    if (aNum !== bNum) return bNum > aNum ? 1 : -1;
  } else {
    const byId = bId.localeCompare(aId);
    if (byId !== 0) return byId;
  }
  return (
    b.entry.hash.localeCompare(a.entry.hash) ||
    a.entry.action.localeCompare(b.entry.action) ||
    (a.entry.holder ?? "").localeCompare(b.entry.holder ?? "")
  );
}

/** Compliance actions on this raise, newest first, following the full handover chain across accounts. */
export async function auditLog(raise: Raise, accounts: string[]): Promise<AuditLogResult> {
  type Op = {
    id?: string;
    type: string;
    transaction_successful?: boolean;
    parameters?: { value: string }[];
    source_account: string;
    created_at: string;
    transaction_hash: string;
  };
  const visited = new Set<string>();
  const queue: string[] = [];
  const queriedAccounts: string[] = [];
  const truncatedAccounts: string[] = [];
  const seenOps = new Set<string>();
  const collected: { entry: ComplianceEntry; opId?: string }[] = [];

  const enqueue = (candidate: unknown) => {
    if (isQueryableAccount(candidate) && !visited.has(candidate)) {
      visited.add(candidate);
      queue.push(candidate);
    }
  };

  for (const account of accounts) enqueue(account);

  while (queue.length > 0) {
    const batch = queue.splice(0, queue.length);
    queriedAccounts.push(...batch);
    const results = await Promise.all(
      batch.map(async (account) => {
        const page = await pages<Op>(
          `${NETWORK.horizonUrl}/accounts/${account}/operations?order=desc&limit=${HORIZON_PAGE_SIZE}`,
          AUDIT_LOG_MAX_PAGES,
        );
        return { account, ...page };
      }),
    );

    for (const { account, records, truncated } of results) {
      if (truncated) truncatedAccounts.push(account);
      for (const op of records) {
        if (
          op.type !== "invoke_host_function" ||
          op.transaction_successful === false ||
          !op.parameters ||
          op.parameters.length < 2 ||
          !op.parameters[0]?.value ||
          !op.parameters[1]?.value
        ) {
          continue;
        }
        const contract = scValToNative(xdr.ScVal.fromXDR(op.parameters[0].value, "base64"));
        if (contract !== CONTRACTS.offering) continue;
        const fnName = String(scValToNative(xdr.ScVal.fromXDR(op.parameters[1].value, "base64")));

        if (fnName === "open_raise") {
          const args = op.parameters.slice(2).map((p) => scValToNative(xdr.ScVal.fromXDR(p.value, "base64")));
          if (String(args[1]) === raise.token) {
            const terms = args[6];
            if (terms && typeof terms === "object" && "compliance" in terms) {
              enqueue((terms as { compliance?: unknown }).compliance);
            }
          }
          continue;
        }

        const action = ACTIONS[fnName];
        if (!action) continue;
        const args = op.parameters.slice(2).map((p) => scValToNative(xdr.ScVal.fromXDR(p.value, "base64")));
        if (Number(args[0]) !== raise.id) continue;

        enqueue(op.source_account);
        if (action === "handover") enqueue(String(args[1]));

        const base = { action, by: op.source_account, at: op.created_at, hash: op.transaction_hash };
        const entry: ComplianceEntry =
          action === "handover"
            ? { ...base, holder: String(args[1]) }
            : action === "clawback"
              ? { ...base, holder: String(args[1]), amount: BigInt(args[2] as bigint | number | string), reason: String(args[3]) }
              : { ...base, holder: String(args[1]), reason: String(args[2]) };

        const dedupeKey = op.id
          ? `id:${op.id}`
          : `sig:${entry.hash}:${entry.action}:${entry.holder ?? ""}:${entry.amount?.toString() ?? ""}:${entry.reason ?? ""}:${entry.by}:${entry.at}`;
        if (seenOps.has(dedupeKey)) continue;
        seenOps.add(dedupeKey);
        collected.push({ entry, opId: op.id });
      }
    }
  }

  collected.sort(compareCollected);
  return {
    events: collected.map((c) => c.entry),
    truncated: truncatedAccounts.length > 0,
    accounts: queriedAccounts,
    truncatedAccounts,
  };
}
