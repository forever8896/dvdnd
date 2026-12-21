import { Keypair, xdr } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Exemption, RaiseState, sc, termsVal, type Raise } from "./chain";
import { AUDIT_LOG_MAX_PAGES, auditLog } from "./compliance";
import { CONTRACTS, NETWORK } from "./config";

const A = Keypair.random().publicKey();
const B = Keypair.random().publicKey();
const C = Keypair.random().publicKey();
const COMPANY = Keypair.random().publicKey();
const HOLDER = Keypair.random().publicKey();
const MISSING = Keypair.random().publicKey();
const TOKEN = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";
const OTHER_CONTRACT = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4";

type MockOp = {
  id: string;
  type: string;
  transaction_successful?: boolean;
  parameters?: { value: string }[];
  source_account: string;
  created_at: string;
  transaction_hash: string;
};

function makeRaise(compliance: string, company = A, id = 7): Raise {
  return {
    id,
    company_id: 1,
    company,
    token: TOKEN,
    price: 10_000_000n,
    min_raise: 100_000_000n,
    max_raise: 500_000_000n,
    deadline: 1_800_000_000n,
    raised: 250_000_000n,
    investors: 3,
    holders: 3,
    state: RaiseState.Succeeded,
    fee_paid: 0n,
    terms: {
      exemption: Exemption.RegS,
      min_ticket: 10_000_000n,
      max_holders: 100,
      lockup_until: 1_800_000_000n,
      compliance,
    },
  };
}

function encodeParams(contract: string, fn: string, args: xdr.ScVal[]): { value: string }[] {
  return [sc.address(contract), xdr.ScVal.scvSymbol(fn), ...args].map((v) => ({
    value: v.toXDR("base64"),
  }));
}

function op(
  id: string,
  by: string,
  at: string,
  hash: string,
  fn: string,
  args: xdr.ScVal[],
  opts: { contract?: string; successful?: boolean; type?: string } = {},
): MockOp {
  return {
    id,
    type: opts.type ?? "invoke_host_function",
    transaction_successful: opts.successful ?? true,
    parameters: encodeParams(opts.contract ?? CONTRACTS.offering, fn, args),
    source_account: by,
    created_at: at,
    transaction_hash: hash,
  };
}

function installHorizonMock(accounts: Record<string, MockOp[] | "404">) {
  const calls = new Map<string, string[]>();
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(rawUrl);
    const match = /^\/accounts\/([^/]+)\/operations$/.exec(url.pathname);
    if (!match) {
      return new Response(JSON.stringify({ status: 404 }), { status: 404 });
    }
    const account = decodeURIComponent(match[1]!);
    const list = calls.get(account) ?? [];
    list.push(rawUrl);
    calls.set(account, list);

    const data = accounts[account];
    if (!data || data === "404") {
      return new Response(JSON.stringify({ status: 404 }), { status: 404 });
    }

    const limit = Number(url.searchParams.get("limit") ?? "200");
    const cursor = url.searchParams.get("cursor");
    const start = cursor ? Number(cursor) : 0;
    const slice = data.slice(start, start + limit);
    const nextCursor = start + slice.length;
    const nextUrl = new URL(`${NETWORK.horizonUrl}/accounts/${account}/operations`);
    nextUrl.searchParams.set("order", "desc");
    nextUrl.searchParams.set("limit", String(limit));
    nextUrl.searchParams.set("cursor", String(nextCursor));

    // Horizon routinely emits _links.next even on the last/partial page.
    return new Response(
      JSON.stringify({
        _embedded: { records: slice },
        _links: { next: { href: nextUrl.toString() } },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });

  return { spy, calls };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("auditLog", () => {
  it("follows multi-hop handovers (A -> B -> C), deduplicates, and filters unrelated/failed ops", async () => {
    const sharedHandover = op("104", A, "2026-11-02T10:00:00Z", "h2", "set_raise_compliance", [sc.u32(7), sc.address(B)]);
    const { calls } = installHorizonMock({
      [C]: [op("107", C, "2026-11-05T10:00:00Z", "h5", "unfreeze_holder", [sc.u32(7), sc.address(HOLDER), sc.string("Cleared")])],
      [B]: [
        op("106", B, "2026-11-04T10:00:00Z", "h4", "set_raise_compliance", [sc.u32(7), sc.address(C)]),
        op("105", B, "2026-11-03T10:00:00Z", "h3", "clawback", [sc.u32(7), sc.address(HOLDER), sc.i128(25_000_000n), sc.string("Court order")]),
        sharedHandover,
      ],
      [A]: [
        sharedHandover,
        op("103", A, "2026-11-02T09:00:00Z", "h-fail", "freeze_holder", [sc.u32(7), sc.address(HOLDER), sc.string("Failed")], { successful: false }),
        op("102", A, "2026-11-02T08:00:00Z", "h-other-raise", "freeze_holder", [sc.u32(99), sc.address(HOLDER), sc.string("Wrong raise")]),
        op("101", A, "2026-11-02T07:00:00Z", "h-other-contract", "freeze_holder", [sc.u32(7), sc.address(HOLDER), sc.string("Wrong contract")], { contract: OTHER_CONTRACT }),
        op("100", A, "2026-11-01T10:00:00Z", "h1", "freeze_holder", [sc.u32(7), sc.address(HOLDER), sc.string("Initial freeze")]),
      ],
    });

    const result = await auditLog(makeRaise(C, A), [C, A]);
    expect(result.truncated).toBe(false);
    expect(result.truncatedAccounts).toEqual([]);
    expect(result.accounts).toEqual([C, A, B]);
    expect(result.events.map((e) => [e.action, e.by, e.hash])).toEqual([
      ["unfreeze", C, "h5"],
      ["handover", B, "h4"],
      ["clawback", B, "h3"],
      ["handover", A, "h2"],
      ["freeze", A, "h1"],
    ]);
    expect(result.events[2]?.amount).toBe(25_000_000n);
    expect(calls.get(B)).toHaveLength(1);
  });

  it("discovers initial compliance agent from company open_raise when company !== initial compliance", async () => {
    installHorizonMock({
      [C]: [op("204", C, "2026-11-04T10:00:00Z", "h4", "freeze_holder", [sc.u32(7), sc.address(HOLDER), sc.string("C freeze")])],
      [COMPANY]: [
        op("200", COMPANY, "2026-11-01T10:00:00Z", "h0", "open_raise", [
          sc.u32(1),
          sc.address(TOKEN),
          sc.i128(10_000_000n),
          sc.i128(100_000_000n),
          sc.i128(500_000_000n),
          sc.u64(1_800_000_000n),
          termsVal({
            exemption: Exemption.RegS,
            min_ticket: 10_000_000n,
            max_holders: 100,
            lockup_until: 1_800_000_000n,
            compliance: A,
          }),
        ]),
      ],
      [A]: [
        op("202", A, "2026-11-02T12:00:00Z", "h2", "set_raise_compliance", [sc.u32(7), sc.address(B)]),
        op("201", A, "2026-11-02T10:00:00Z", "h1", "freeze_holder", [sc.u32(7), sc.address(HOLDER), sc.string("A freeze")]),
      ],
      [B]: [op("203", B, "2026-11-03T10:00:00Z", "h3", "set_raise_compliance", [sc.u32(7), sc.address(C)])],
    });

    const result = await auditLog(makeRaise(C, COMPANY), [C, COMPANY]);
    expect(result.truncated).toBe(false);
    expect(result.accounts).toEqual([C, COMPANY, A, B]);
    expect(result.events.map((e) => e.hash)).toEqual(["h4", "h3", "h2", "h1"]);
  });

  it("guards against handover cycles (A -> B -> A) without duplicate fetches or loops", async () => {
    const { calls } = installHorizonMock({
      [A]: [
        op("303", A, "2026-11-03T10:00:00Z", "h3", "unfreeze_holder", [sc.u32(7), sc.address(HOLDER), sc.string("Done")]),
        op("301", A, "2026-11-01T10:00:00Z", "h1", "set_raise_compliance", [sc.u32(7), sc.address(B)]),
      ],
      [B]: [op("302", B, "2026-11-02T10:00:00Z", "h2", "set_raise_compliance", [sc.u32(7), sc.address(A)])],
    });

    const result = await auditLog(makeRaise(A, A), [A, A]);
    expect(result.truncated).toBe(false);
    expect(result.accounts).toEqual([A, B]);
    expect(calls.get(A)).toHaveLength(1);
    expect(calls.get(B)).toHaveLength(1);
    expect(result.events.map((e) => e.hash)).toEqual(["h3", "h2", "h1"]);
  });

  it("skips contract addresses and handles missing 404 intermediate accounts gracefully", async () => {
    const { calls } = installHorizonMock({
      [A]: [
        op("402", A, "2026-11-02T10:00:00Z", "h2", "set_raise_compliance", [sc.u32(7), sc.address(TOKEN)]),
        op("401", A, "2026-11-01T10:00:00Z", "h1", "set_raise_compliance", [sc.u32(7), sc.address(MISSING)]),
      ],
      [MISSING]: "404",
    });

    const result = await auditLog(makeRaise(A, A), [A, TOKEN]);
    expect(result.truncated).toBe(false);
    expect(result.accounts).toEqual([A, MISSING]);
    expect(calls.has(TOKEN)).toBe(false);
    expect(result.events.map((e) => e.hash)).toEqual(["h2", "h1"]);
  });

  it("detects Horizon truncation accurately despite _links.next on final pages", async () => {
    const makeSeries = (count: number) =>
      Array.from({ length: count }, (_, idx) =>
        op(
          String(10_000 - idx),
          A,
          `2026-11-01T00:00:${String(idx % 60).padStart(2, "0")}Z`,
          `h-${idx}`,
          "freeze_holder",
          [sc.u32(7), sc.address(HOLDER), sc.string(`r-${idx}`)],
        ),
      );

    // 1. Under cap (50 ops, _links.next present) -> truncated: false
    installHorizonMock({ [A]: makeSeries(50) });
    const under = await auditLog(makeRaise(A, A), [A]);
    expect(under.truncated).toBe(false);
    expect(under.events).toHaveLength(50);

    vi.restoreAllMocks();

    // 2. Exact cap (2,000 ops = 10 full pages, probe limit=1 returns 0) -> truncated: false
    const exactCalls = installHorizonMock({ [A]: makeSeries(AUDIT_LOG_MAX_PAGES * 200) }).calls;
    const exact = await auditLog(makeRaise(A, A), [A]);
    expect(exact.truncated).toBe(false);
    expect(exact.truncatedAccounts).toEqual([]);
    expect(exact.events).toHaveLength(AUDIT_LOG_MAX_PAGES * 200);
    expect(exactCalls.get(A)).toHaveLength(AUDIT_LOG_MAX_PAGES + 1);

    vi.restoreAllMocks();

    // 3. Over cap (2,001 ops, probe limit=1 returns 1) -> truncated: true
    const overCalls = installHorizonMock({ [A]: makeSeries(AUDIT_LOG_MAX_PAGES * 200 + 1) }).calls;
    const over = await auditLog(makeRaise(A, A), [A]);
    expect(over.truncated).toBe(true);
    expect(over.truncatedAccounts).toEqual([A]);
    expect(over.events).toHaveLength(AUDIT_LOG_MAX_PAGES * 200);
    expect(overCalls.get(A)).toHaveLength(AUDIT_LOG_MAX_PAGES + 1);
  });

  it("propagates truncation when an intermediate discovered transfer agent hits the page cap", async () => {
    const filler = Array.from({ length: AUDIT_LOG_MAX_PAGES * 200 }, (_, idx) =>
      op(String(5000 - idx), B, "2026-11-02T00:00:00Z", `hb-${idx}`, "freeze_holder", [
        sc.u32(7),
        sc.address(HOLDER),
        sc.string(`b-${idx}`),
      ]),
    );
    installHorizonMock({
      [C]: [op("9002", C, "2026-11-04T10:00:00Z", "hc-1", "unfreeze_holder", [sc.u32(7), sc.address(HOLDER), sc.string("C unfreeze")])],
      [A]: [op("9001", A, "2026-11-01T10:00:00Z", "ha-1", "set_raise_compliance", [sc.u32(7), sc.address(B)])],
      [B]: [op("9000", B, "2026-11-03T10:00:00Z", "hb-top", "set_raise_compliance", [sc.u32(7), sc.address(C)]), ...filler],
    });

    const result = await auditLog(makeRaise(C, A), [C, A]);
    expect(result.truncated).toBe(true);
    expect(result.truncatedAccounts).toEqual([B]);
    expect(result.events[0]?.hash).toBe("hc-1");
    expect(result.events[1]?.hash).toBe("hb-top");
    expect(result.events.at(-1)?.hash).toBe("ha-1");
  });
});
