import { nativeToScVal } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import { Exemption } from "./chain";
import { auditLog } from "./compliance";
import { CONTRACTS } from "./config";
import { auditLogCsv } from "./csv";

const ACCOUNT_A = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const ACCOUNT_B = "GBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA6F4";
const ACCOUNT_C = "GCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA3B2";
const ACCOUNT_D = "GDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA5C7";
const HOLDER_X = "GEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA2D9";
const OFFERING = CONTRACTS.offering;
const HORIZON = "https://horizon.test";

type ScValTypeOpt = NonNullable<Parameters<typeof nativeToScVal>[1]>["type"];

function encodeParam(val: unknown, type?: ScValTypeOpt) {
  return { value: nativeToScVal(val, type ? { type } : undefined).toXDR("base64") };
}

function makeInvokeOp(opts: {
  id: string;
  fn: string;
  args: Array<{ val: unknown; type?: ScValTypeOpt }>;
  by: string;
  at: string;
  hash: string;
  contract?: string;
}) {
  return {
    id: opts.id,
    type: "invoke_host_function",
    transaction_successful: true,
    source_account: opts.by,
    created_at: opts.at,
    transaction_hash: opts.hash,
    parameters: [
      encodeParam(opts.contract ?? OFFERING, "string"),
      encodeParam(opts.fn, "symbol"),
      ...opts.args.map((a) => encodeParam(a.val, a.type)),
    ],
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("auditLog handover chain and truncation (#67)", () => {
  it("discovers intermediate transfer agents across an A → B → C compliance handover chain", async () => {
    const opsByAccount: Record<string, unknown[]> = {
      [ACCOUNT_A]: [
        makeInvokeOp({
          id: "op-1",
          fn: "set_raise_compliance",
          args: [{ val: 7, type: "u64" }, { val: ACCOUNT_B, type: "string" }],
          by: ACCOUNT_A,
          at: "2026-06-01T10:00:00Z",
          hash: "hash-handover-a-b",
        }),
      ],
      [ACCOUNT_B]: [
        makeInvokeOp({
          id: "op-2",
          fn: "freeze_holder",
          args: [
            { val: 7, type: "u64" },
            { val: HOLDER_X, type: "string" },
            { val: "Sanctions review", type: "string" },
          ],
          by: ACCOUNT_B,
          at: "2026-06-02T12:00:00Z",
          hash: "hash-freeze-by-b",
        }),
        makeInvokeOp({
          id: "op-3",
          fn: "set_raise_compliance",
          args: [{ val: 7, type: "u64" }, { val: ACCOUNT_C, type: "string" }],
          by: ACCOUNT_B,
          at: "2026-06-03T15:00:00Z",
          hash: "hash-handover-b-c",
        }),
      ],
      [ACCOUNT_C]: [
        makeInvokeOp({
          id: "op-4",
          fn: "unfreeze_holder",
          args: [
            { val: 7, type: "u64" },
            { val: HOLDER_X, type: "string" },
            { val: "Cleared by transfer agent C", type: "string" },
          ],
          by: ACCOUNT_C,
          at: "2026-06-04T09:00:00Z",
          hash: "hash-unfreeze-by-c",
        }),
      ],
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const match = url.match(/\/accounts\/([^/]+)\/operations/);
      const account = match?.[1] ?? "";
      return jsonResponse({
        _embedded: { records: opsByAccount[account] ?? [] },
      });
    });

    // Seed only with current compliance (C) and company (A) — intermediate agent B is missing initially.
    const result = await auditLog({ id: 7 }, [ACCOUNT_C, ACCOUNT_A], {
      fetchFn: fetchMock as unknown as typeof fetch,
      horizonUrl: HORIZON,
      offeringContract: OFFERING,
    });

    expect(result.truncated).toBe(false);
    expect(result.truncatedAccounts).toEqual([]);
    expect(result.scannedAccounts).toEqual(expect.arrayContaining([ACCOUNT_A, ACCOUNT_B, ACCOUNT_C]));
    expect(result.events.map((e) => e.hash)).toEqual([
      "hash-unfreeze-by-c",
      "hash-handover-b-c",
      "hash-freeze-by-b",
      "hash-handover-a-b",
    ]);
    expect(result.events[2]).toMatchObject({
      action: "freeze",
      by: ACCOUNT_B,
      holder: HOLDER_X,
      reason: "Sanctions review",
    });
  });

  it("follows multi-hop handovers (A → B → D → C) without looping on cycles", async () => {
    const opsByAccount: Record<string, unknown[]> = {
      [ACCOUNT_A]: [
        makeInvokeOp({
          id: "op-a1",
          fn: "set_raise_compliance",
          args: [{ val: 9, type: "u64" }, { val: ACCOUNT_B, type: "string" }],
          by: ACCOUNT_A,
          at: "2026-06-01T01:00:00Z",
          hash: "h-ab",
        }),
      ],
      [ACCOUNT_B]: [
        makeInvokeOp({
          id: "op-b1",
          fn: "set_raise_compliance",
          args: [{ val: 9, type: "u64" }, { val: ACCOUNT_D, type: "string" }],
          by: ACCOUNT_B,
          at: "2026-06-02T01:00:00Z",
          hash: "h-bd",
        }),
      ],
      [ACCOUNT_D]: [
        makeInvokeOp({
          id: "op-d1",
          fn: "clawback",
          args: [
            { val: 9, type: "u64" },
            { val: HOLDER_X, type: "string" },
            { val: 500n, type: "i128" },
            { val: "Court order", type: "string" },
          ],
          by: ACCOUNT_D,
          at: "2026-06-03T01:00:00Z",
          hash: "h-d-clawback",
        }),
        makeInvokeOp({
          id: "op-d2",
          fn: "set_raise_compliance",
          args: [{ val: 9, type: "u64" }, { val: ACCOUNT_C, type: "string" }],
          by: ACCOUNT_D,
          at: "2026-06-04T01:00:00Z",
          hash: "h-dc",
        }),
      ],
      [ACCOUNT_C]: [
        // Hand back to A to verify cycle termination.
        makeInvokeOp({
          id: "op-c1",
          fn: "set_raise_compliance",
          args: [{ val: 9, type: "u64" }, { val: ACCOUNT_A, type: "string" }],
          by: ACCOUNT_C,
          at: "2026-06-05T01:00:00Z",
          hash: "h-ca",
        }),
      ],
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const account = url.match(/\/accounts\/([^/]+)\/operations/)?.[1] ?? "";
      return jsonResponse({ _embedded: { records: opsByAccount[account] ?? [] } });
    });

    const result = await auditLog({ id: 9 }, [ACCOUNT_C, ACCOUNT_A], {
      fetchFn: fetchMock as unknown as typeof fetch,
      horizonUrl: HORIZON,
      offeringContract: OFFERING,
    });

    expect(result.scannedAccounts).toHaveLength(4);
    expect(result.events.find((e) => e.hash === "h-d-clawback")).toMatchObject({
      action: "clawback",
      by: ACCOUNT_D,
      amount: 500n,
      reason: "Court order",
    });
  });

  it("sets truncated=true when Horizon still has a next cursor at the pagination cap", async () => {
    const page1 = [
      makeInvokeOp({
        id: "p1-1",
        fn: "freeze_holder",
        args: [{ val: 3, type: "u64" }, { val: HOLDER_X, type: "string" }, { val: "Page 1", type: "string" }],
        by: ACCOUNT_A,
        at: "2026-07-02T10:00:00Z",
        hash: "hash-p1",
      }),
      { id: "p1-2", type: "payment", source_account: ACCOUNT_A, created_at: "2026-07-02T09:00:00Z", transaction_hash: "tx-pay-1" },
    ];
    const page2 = [
      makeInvokeOp({
        id: "p2-1",
        fn: "unfreeze_holder",
        args: [{ val: 3, type: "u64" }, { val: HOLDER_X, type: "string" }, { val: "Page 2", type: "string" }],
        by: ACCOUNT_A,
        at: "2026-07-01T10:00:00Z",
        hash: "hash-p2",
      }),
      { id: "p2-2", type: "payment", source_account: ACCOUNT_A, created_at: "2026-07-01T09:00:00Z", transaction_hash: "tx-pay-2" },
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("cursor=page2")) {
        return jsonResponse({
          _embedded: { records: page2 },
          _links: { next: { href: `${HORIZON}/accounts/${ACCOUNT_A}/operations?cursor=page3` } },
        });
      }
      return jsonResponse({
        _embedded: { records: page1 },
        _links: { next: { href: `${HORIZON}/accounts/${ACCOUNT_A}/operations?cursor=page2` } },
      });
    });

    const result = await auditLog({ id: 3 }, [ACCOUNT_A], {
      maxPages: 2,
      pageSize: 2,
      fetchFn: fetchMock as unknown as typeof fetch,
      horizonUrl: HORIZON,
      offeringContract: OFFERING,
    });

    expect(result.truncated).toBe(true);
    expect(result.truncatedAccounts).toEqual([ACCOUNT_A]);
    expect(result.events.map((e) => e.hash)).toEqual(["hash-p1", "hash-p2"]);

    // Verify CSV includes truncation metadata when truncated=true and omits it when false.
    const truncatedCsv = auditLogCsv(
      { id: 3, company: "Acme GmbH", exemption: Exemption.RegS },
      result.events,
      new Date("2026-07-03T00:00:00Z"),
      { truncated: true },
    );
    expect(truncatedCsv).toContain("truncated,yes (Horizon pagination cap reached; older actions may be omitted)");

    const fullCsv = auditLogCsv(
      { id: 3, company: "Acme GmbH", exemption: Exemption.RegS },
      result.events,
      new Date("2026-07-03T00:00:00Z"),
      { truncated: false },
    );
    expect(fullCsv).not.toContain("truncated,");
  });
});
