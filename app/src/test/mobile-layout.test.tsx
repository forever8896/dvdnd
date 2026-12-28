import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  reads: [] as unknown[],
  path: "/company",
  signedIn: true,
}));
vi.mock("@/lib/hooks", () => ({
  useAsync: () => ({
    data: state.reads.shift(),
    loading: false,
    error: null,
    reload: async () => {},
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => state.path,
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/lib/wallet", () => ({
  isEligible: () => true,
  useWallet: () => ({
    ready: true,
    signer: state.signedIn
      ? {
          company: {
            publicKey:
              "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
            kind: "external",
          },
          investor: {
            publicKey:
              "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
          },
        }
      : { company: null, investor: null },
    balances: { company: { usdc: 123456.78 }, investor: { usdc: 123456.78 } },
    refresh: async () => {},
    eligibleUntil: 2000000000,
  }),
}));
// Keep network/wallet setup out of a read-only layout fixture.
vi.mock("@/components/demo-switcher", () => ({ DemoSwitcher: () => null }));
vi.stubGlobal("React", React);

import Company from "@/app/company/page";
import Raise from "@/app/company/raise/page";
import Compliance from "@/app/company/compliance/page";
import Portfolio from "@/app/portfolio/page";
import { Nav } from "@/components/nav";
import { Footer } from "@/components/footer";
import {
  CompanyStatus,
  encodeProfile,
  Exemption,
  RaiseState,
  toUnits,
} from "@/lib/chain";

const address = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const company = {
  id: 1,
  owner: address,
  name: "Andes International Components and Manufacturing",
  country: 152,
  status: CompanyStatus.Active,
  payout_bps: 5000,
  period_secs: 2592000n,
  profile_uri: encodeProfile({
    sector: "Manufacturing",
    city: "Santiago",
    description: "Layout fixture",
    netProfit: 360,
  }),
};
const listing = {
  company,
  profile: {
    sector: "Manufacturing",
    city: "Santiago",
    description: "Layout fixture",
    netProfit: 360,
  },
  raise: {
    id: 1,
    company_id: 1,
    company: address,
    token: address,
    price: toUnits(1),
    min_raise: toUnits(400),
    max_raise: toUnits(1000),
    raised: toUnits(1000),
    deadline: 1798243200n,
    investors: 12,
    holders: 2,
    state: RaiseState.Succeeded,
    fee_paid: toUnits(10),
    terms: {
      exemption: Exemption.RegS,
      compliance: address,
      lockup_until: 0n,
      min_ticket: 0n,
      max_holders: 500,
    },
  },
};
const pool = {
  period: 2,
  acc: 0n,
  active_total: toUnits(600),
  pending_total: toUnits(200),
  total_distributed: toUnits(180),
  last_distribution: 1798243200n,
};
const holder = {
  account: address,
  wallet: toUnits(250),
  locked: toUnits(100),
  authorized: true,
  eligibleUntil: 2000000000,
};
const log = {
  events: [
    {
      action: "freeze",
      holder: address,
      reason: "Court order REF20261226ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
      by: address,
      at: "2026-12-24T12:00:00Z",
      hash: "a".repeat(64),
    },
  ],
  truncated: false,
  accounts: [address],
  truncatedAccounts: [],
};
const holding = {
  listing,
  wallet: 250,
  inOrders: 0,
  locked: 100,
  pending: 25,
  claimable: 15,
  frozen: false,
  pool,
  position: {
    active: toUnits(100),
    pending: toUnits(25),
    pending_from: 3,
    debt: 0n,
    owed: toUnits(15),
  },
};
const cases = [
  {
    name: "dashboard",
    path: "/company",
    component: Company,
    reads: [company, [listing], pool],
    heading: "Company dashboard",
    regions: [],
  },
  {
    name: "raise",
    path: "/company/raise",
    component: Raise,
    reads: [{ company, listings: [], fee: 10, testnetVerifier: null }],
    heading: "Set up your raise",
    regions: [],
  },
  {
    name: "compliance",
    path: "/company/compliance",
    component: Compliance,
    reads: [
      {
        company,
        listings: [listing, { ...listing, raise: { ...listing.raise, id: 2 } }],
      },
      {
        holders: [
          holder,
          {
            ...holder,
            account: address.replace("WHF", "XYZ"),
            authorized: false,
          },
        ],
        asset: { code: "ANDES", issuer: address },
      },
      log,
    ],
    heading: "Compliance",
    regions: ["Holders table", "Audit log table"],
  },
  {
    name: "portfolio",
    path: "/portfolio",
    component: Portfolio,
    reads: [
      {
        holdings: [holding],
        escrow: [
          {
            listing: {
              ...listing,
              raise: { ...listing.raise, id: 2, state: RaiseState.Open },
            },
            amount: 150,
          },
        ],
        totals: { tokensValue: 375, escrow: 150, claimable: 15, locked: 100 },
      },
    ],
    heading: "Portfolio",
    regions: ["Holdings table", "Escrow table"],
  },
];

describe("populated account page layout fixtures", () => {
  for (const scenario of cases)
    it(scenario.name, () => {
      state.signedIn = true;
      state.path = scenario.path;
      state.reads = [...scenario.reads];
      const html = renderToStaticMarkup(
        <>
          <Nav />
          <scenario.component />
          <Footer />
        </>,
      );
      expect(html).toContain(scenario.heading);
      expect(state.reads).toHaveLength(0);
      // Native headers and focusable named regions survive responsive styling.
      if (!process.env.MOBILE_AUDIT_BASELINE)
        for (const label of scenario.regions) {
          expect(html).toContain(
            `role="region" aria-label="${label}" tabindex="0"`,
          );
          expect(html).toContain('<th scope="col"');
        }
      const out = process.env.MOBILE_AUDIT_OUTPUT;
      if (out) {
        mkdirSync(out, { recursive: true });
        const css = readFileSync(
          join(process.cwd(), "src/app/globals.css"),
          "utf8",
        );
        writeFileSync(
          join(out, `${scenario.name}.html`),
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${scenario.name} layout fixture</title><style>${css}</style></head><body>${html}</body></html>`,
        );
      }
    });
});

for (const scenario of cases)
  it(`${scenario.name} signed-out gate`, () => {
    state.signedIn = false;
    state.reads = [null];
    const html = renderToStaticMarkup(<scenario.component />);
    expect(html).toContain('class="page account-page"');
    expect(html).toContain('href="/signin"');
  });
it("onboarding uses the same responsive account-page rules", () => {
  state.signedIn = true;
  state.reads = [null];
  const html = renderToStaticMarkup(<Company />);
  expect(html).toContain('class="page onb account-page"');
});
