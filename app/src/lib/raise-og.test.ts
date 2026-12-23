import { describe, expect, it } from "vitest";
import { CompanyStatus, Exemption, RaiseState, type Listing } from "./chain";
import { UNIT } from "./config";
import {
  buildRaiseMetadata,
  fallbackRaiseCardData,
  formatRaiseCardData,
  loadRaiseCardData,
  ogImageCacheControl,
} from "./raise-og";

function sampleListing(exemption: Exemption = Exemption.RegS): Listing {
  return {
    company: {
      id: 1,
      owner: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
      name: "Helvetia Precision AG",
      country: 756,
      profile_uri: "",
      agreement_hash: new Uint8Array(32),
      payout_bps: 1500,
      period_secs: 90n * 86400n,
      status: CompanyStatus.Active,
    },
    profile: {
      sector: "Manufacturing",
      city: "Zurich",
      description: "Precision tooling",
      netProfit: 250_000,
    },
    raise: {
      id: 42,
      company_id: 1,
      company: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
      token: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4",
      price: 25n * UNIT,
      min_raise: 50_000n * UNIT,
      max_raise: 200_000n * UNIT,
      deadline: 1_900_000_000n,
      raised: 100_000n * UNIT,
      state: RaiseState.Open,
      investors: 18,
      holders: 0,
      fee_paid: 0n,
      terms: {
        exemption,
        lockup_until: 1_930_000_000n,
        max_holders: 99,
        min_ticket: 500n * UNIT,
        compliance: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
      },
    },
  };
}

describe("dynamic raise OpenGraph card formatting (#71)", () => {
  it("formats on-chain raise facts cleanly with zero promotional language", () => {
    const card = formatRaiseCardData(sampleListing(Exemption.RegSAnd506c), "HLVT");

    expect(card).toMatchObject({
      available: true,
      raiseId: 42,
      companyName: "Helvetia Precision AG",
      tokenCode: "HLVT",
      priceUsdc: "25.00 USDC",
      exemptionBadge: "Reg S + 506(c)",
      profitSharePct: "15%",
      raisedUsdc: "100,000 USDC",
      minTargetUsdc: "50,000 USDC",
      maxTargetUsdc: "200,000 USDC",
      progressPct: 50,
      minMarkerPct: 25,
    });

    const meta = buildRaiseMetadata(card);
    const metaText = `${String(meta.title)} ${String(meta.description)}`;
    expect(metaText).toContain("Helvetia Precision AG");
    expect(metaText).toContain("HLVT");
    expect(metaText).toContain("25.00 USDC");
    expect(metaText).toContain("15%");
    expect(metaText).not.toMatch(/guaranteed|target yield|high return/i);
  });

  it("maps Reg S and 506(c) exemption badges accurately", () => {
    expect(formatRaiseCardData(sampleListing(Exemption.RegS), "A").exemptionBadge).toBe("Reg S");
    expect(formatRaiseCardData(sampleListing(Exemption.RegD506c), "B").exemptionBadge).toBe("506(c)");
  });

  it("falls back gracefully when raise ID is invalid or RPC is unavailable", async () => {
    const invalid = await loadRaiseCardData("not-a-number");
    expect(invalid.available).toBe(false);
    expect(invalid.raiseId).toBeNull();

    const rpcDown = await loadRaiseCardData("42", {
      fetchListing: async () => {
        throw new Error("RPC unreachable");
      },
    });
    expect(rpcDown.available).toBe(false);
    expect(rpcDown.raiseId).toBe(42);
    expect(rpcDown.companyName).toBe("Raise #42");
    expect(rpcDown.tokenCode).toBe("—");
    expect(rpcDown.priceUsdc).toBe("—");
    expect(rpcDown.profitSharePct).toBe("—");

    const fallbackMeta = buildRaiseMetadata(fallbackRaiseCardData("42"));
    expect(String(fallbackMeta.title)).toBe("Raise #42");
    expect(String(fallbackMeta.description)).not.toMatch(/guaranteed|target yield/i);
  });

  it("uses short non-immutable Cache-Control TTLs for live and fallback OG images", () => {
    const live = ogImageCacheControl(true);
    expect(live).toBe("public, max-age=60, s-maxage=60, stale-while-revalidate=300");
    expect(live).not.toContain("immutable");

    const fallback = ogImageCacheControl(false);
    expect(fallback).toBe("public, max-age=15, s-maxage=15");
    expect(fallback).not.toContain("immutable");
  });

  it("loads on-chain data and tolerates token-code lookup failure", async () => {
    const card = await loadRaiseCardData("42", {
      fetchListing: async () => sampleListing(Exemption.RegS),
      fetchTokenCode: async () => {
        throw new Error("token read failed");
      },
    });
    expect(card.available).toBe(true);
    expect(card.tokenCode).toBe("RAISE-42");
  });
});
