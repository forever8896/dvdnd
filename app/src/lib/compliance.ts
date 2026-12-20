// Read model for a raise's compliance console: who holds the share token (and
// whether they're frozen), and the audit log of compliance actions. Both come
// from Horizon, which keeps full history, rather than the RPC's week of events.

import { scValToNative, xdr } from "@stellar/stellar-sdk";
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

export type AuditLogResult = {
  events: ComplianceEntry[];
  /** True when at least one scanned account still had a Horizon `next` cursor at the pagination cap. */
  truncated: boolean;
  /** Accounts whose Horizon operation history hit the pagination cap. */
  truncatedAccounts: string[];
  /** All compliance/company accounts scanned (including intermediate transfer agents discovered via handover). */
  scannedAccounts: string[];
};

export type AuditLogOptions = {
  /** Maximum Horizon pages fetched per account (defaults to 10 = 2,000 operations). */
  maxPages?: number;
  /** Expected page size in the Horizon `limit=` parameter (defaults to 200). */
  pageSize?: number;
  /** Maximum unique accounts to follow along handover chains (defaults to 50). */
  maxAccounts?: number;
  /** Override `fetch` (for testing). */
  fetchFn?: typeof fetch;
  /** Override offering contract ID (for testing). */
  offeringContract?: string;
  /** Override Horizon base URL (for testing). */
  horizonUrl?: string;
};

type HorizonPage<T> = { _embedded?: { records: T[] }; _links?: { next?: { href: string } } };

async function pages<T>(
  first: string,
  limit = 50,
  pageSize = 200,
  fetchFn: typeof fetch = fetch,
): Promise<{ records: T[]; truncated: boolean }> {
  const out: T[] = [];
  let url: string | null = first;
  let truncated = false;
  for (let i = 0; url && i < limit; i++) {
    const res = await fetchFn(url);
    if (!res.ok) throw new Error(`Horizon request failed (${res.status})`);
    const body = (await res.json()) as HorizonPage<T>;
    const records = body._embedded?.records ?? [];
    out.push(...records);
    const nextHref = body._links?.next?.href ?? null;
    const hasMore = records.length >= pageSize && Boolean(nextHref);
    if (!hasMore) {
      url = null;
      break;
    }
    if (i === limit - 1) {
      truncated = true;
    }
    url = nextHref;
  }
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
  const { records: accounts } = await pages<Account>(`${NETWORK.horizonUrl}/accounts?asset=${code}:${issuer}&limit=200`);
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

/**
 * Compliance actions on this raise, newest first.
 *
 * Follows `set_raise_compliance` handover events iteratively so intermediate
 * transfer agents (e.g. A → B → C) are discovered and scanned, and reports
 * whether any account hit Horizon's pagination cap (`truncated`).
 */
export async function auditLog(
  raise: Pick<Raise, "id">,
  accounts: string[],
  options: AuditLogOptions = {},
): Promise<AuditLogResult> {
  type Op = {
    id?: string;
    type: string;
    transaction_successful?: boolean;
    parameters?: { value: string }[];
    source_account: string;
    created_at: string;
    transaction_hash: string;
  };

  const maxPages = options.maxPages ?? 10;
  const pageSize = options.pageSize ?? 200;
  const maxAccounts = options.maxAccounts ?? 50;
  const fetchFn = options.fetchFn ?? fetch;
  const offeringContract = options.offeringContract ?? CONTRACTS.offering;
  const horizonUrl = options.horizonUrl ?? NETWORK.horizonUrl;

  const scanned = new Set<string>();
  const queue: string[] = [];
  const enqueue = (account?: string) => {
    const trimmed = account?.trim();
    if (!trimmed || scanned.has(trimmed) || queue.includes(trimmed)) return;
    if (scanned.size + queue.length >= maxAccounts) return;
    queue.push(trimmed);
  };

  for (const a of accounts) enqueue(a);

  const entries: ComplianceEntry[] = [];
  const seenKeys = new Set<string>();
  const truncatedAccounts: string[] = [];

  while (queue.length > 0) {
    const batch = queue.splice(0, queue.length);
    for (const a of batch) scanned.add(a);

    const results = await Promise.all(
      batch.map(async (account) => {
        const pageResult = await pages<Op>(
          `${horizonUrl}/accounts/${account}/operations?order=desc&limit=${pageSize}`,
          maxPages,
          pageSize,
          fetchFn,
        );
        return { account, ...pageResult };
      }),
    );

    for (const { account, records, truncated } of results) {
      if (truncated) truncatedAccounts.push(account);
      for (const op of records) {
        if (op.type !== "invoke_host_function" || op.transaction_successful === false || !op.parameters) continue;
        const [contract, fn, ...args] = op.parameters.map((p) => scValToNative(xdr.ScVal.fromXDR(p.value, "base64")));
        const action = ACTIONS[String(fn)];
        if (contract !== offeringContract || !action || Number(args[0]) !== raise.id) continue;

        const base = { action, by: op.source_account, at: op.created_at, hash: op.transaction_hash };
        let entry: ComplianceEntry;
        if (action === "handover") {
          const nextAgent = String(args[1]);
          entry = { ...base, holder: nextAgent };
          enqueue(nextAgent);
          enqueue(op.source_account);
        } else if (action === "clawback") {
          entry = { ...base, holder: String(args[1]), amount: BigInt(args[2] as bigint), reason: String(args[3]) };
        } else {
          entry = { ...base, holder: String(args[1]), reason: String(args[2]) };
        }

        const dedupKey = op.id ?? `${entry.hash}:${entry.action}:${entry.holder ?? ""}:${entry.by}:${entry.at}`;
        if (!seenKeys.has(dedupKey)) {
          seenKeys.add(dedupKey);
          entries.push(entry);
        }
      }
    }
  }

  entries.sort((a, b) => b.at.localeCompare(a.at));
  return {
    events: entries,
    truncated: truncatedAccounts.length > 0,
    truncatedAccounts,
    scannedAccounts: [...scanned],
  };
}
