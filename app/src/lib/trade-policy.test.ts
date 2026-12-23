import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DISCOVER_PROFIT_SHARE_LABEL,
  discoverDisplayStatus,
  parseTradeEnabled,
  partitionDiscoverListings,
  SELF_CUSTODIAL_TRADE_BANNER,
  SELF_CUSTODIAL_TRADE_DISCLOSURES,
  TRADE_DISABLED_NOTICE,
} from "./trade-policy";

describe("secondary trading feature flag & disclosures (#69)", () => {
  it("parses NEXT_PUBLIC_TRADE_ENABLED explicitly and uses safe defaults per network", () => {
    expect(parseTradeEnabled("1", false)).toBe(true);
    expect(parseTradeEnabled("true", false)).toBe(true);
    expect(parseTradeEnabled("TRUE", false)).toBe(true);

    expect(parseTradeEnabled("0", true)).toBe(false);
    expect(parseTradeEnabled("false", true)).toBe(false);
    expect(parseTradeEnabled("FALSE", true)).toBe(false);

    // Unset: enabled on testnet demos, disabled by default on mainnet/regulated deployments.
    expect(parseTradeEnabled(undefined, true)).toBe(true);
    expect(parseTradeEnabled("", true)).toBe(true);
    expect(parseTradeEnabled(undefined, false)).toBe(false);
    expect(parseTradeEnabled("   ", false)).toBe(false);
  });

  it("includes all core SEC April 2026 self-custodial disclosure topics", () => {
    const combined = SELF_CUSTODIAL_TRADE_DISCLOSURES.map((d) => `${d.heading} ${d.body}`).join(" ");
    expect(combined).toMatch(/NOT registered with or regulated by the SEC/i);
    expect(combined).toMatch(/broker-dealer/i);
    expect(combined).toMatch(/non-custodial/i);
    expect(combined).toMatch(/Stellar.*SDEX/i);
    expect(combined).toMatch(/no order[- ]routing/i);
    expect(combined).toMatch(/\$0 trading fees/i);
    expect(TRADE_DISABLED_NOTICE.title.length).toBeGreaterThan(10);
    expect(TRADE_DISABLED_NOTICE.body).toMatch(/self-custodial/i);
  });

  it("keeps funded/succeeded raises visible on /discover with Funded status when TRADE_ENABLED is false", () => {
    const listings = [
      { id: 1, status: "Open" as const },
      { id: 2, status: "Trading" as const },
      { id: 3, status: "Funded" as const },
    ];

    const whenDisabled = partitionDiscoverListings(listings, (l) => l.status, false);
    expect(whenDisabled.raises.map((l) => l.id)).toEqual([1, 2, 3]);
    expect(whenDisabled.trading).toEqual([]);
    expect(discoverDisplayStatus("Trading", false)).toBe("Funded");
    expect(discoverDisplayStatus("Open", false)).toBe("Open");

    const whenEnabled = partitionDiscoverListings(listings, (l) => l.status, true);
    expect(whenEnabled.raises.map((l) => l.id)).toEqual([1, 3]);
    expect(whenEnabled.trading.map((l) => l.id)).toEqual([2]);
    expect(discoverDisplayStatus("Trading", true)).toBe("Trading");
  });

  it("replaces promotional Target yield copy on /discover and gates /trade UI behind TRADE_ENABLED", () => {
    const discoverSrc = readFileSync(new URL("../app/discover/page.tsx", import.meta.url), "utf8");
    const tradeSrc = readFileSync(new URL("../app/trade/[id]/page.tsx", import.meta.url), "utf8");
    const raiseSrc = readFileSync(new URL("../app/raise/[id]/page.tsx", import.meta.url), "utf8");
    const portfolioSrc = readFileSync(new URL("../app/portfolio/page.tsx", import.meta.url), "utf8");

    expect(DISCOVER_PROFIT_SHARE_LABEL).toBe("Committed profit share");
    expect(discoverSrc).not.toMatch(/Target yield/i);
    expect(discoverSrc).toContain("DISCOVER_PROFIT_SHARE_LABEL");
    expect(discoverSrc).toContain("TRADE_ENABLED");
    expect(discoverSrc).toContain("partitionDiscoverListings");
    expect(discoverSrc).toContain("discoverDisplayStatus");

    expect(tradeSrc).toContain("TRADE_ENABLED");
    expect(tradeSrc).toContain("TRADE_DISABLED_NOTICE");
    expect(tradeSrc).toContain("SELF_CUSTODIAL_TRADE_DISCLOSURES");
    expect(tradeSrc).toContain("SELF_CUSTODIAL_TRADE_BANNER");
    expect(SELF_CUSTODIAL_TRADE_BANNER).toMatch(/self-custodial/i);

    expect(raiseSrc).toContain("TRADE_ENABLED");
    expect(portfolioSrc).toContain("TRADE_ENABLED");
  });
});
