import { describe, expect, it } from "vitest";
import { UNIT } from "./config";
import {
  CALCULATOR_DISCLAIMER,
  calculateRaiseShare,
  formatDividendRange,
} from "./raise-calculator";

describe("raise investor share & dividend calculator (#72)", () => {
  const baseInput = {
    priceUnits: 10n * UNIT, // 10 USDC per token
    minRaiseUnits: 50_000n * UNIT, // 5,000 tokens
    maxRaiseUnits: 200_000n * UNIT, // 20,000 tokens
    raisedUnits: 150_000n * UNIT, // 50,000 USDC remaining
    minTicketUnits: 500n * UNIT, // 500 USDC min ticket
    payoutBps: 2000, // 20% of annual net profit
    annualNetProfitUsdc: 100_000, // 20,000 USDC dividend pool
  };

  it("computes exact minted tokens, min/max pool shares, and illustrative annual dividends", () => {
    const out = calculateRaiseShare({ ...baseInput, contributionUsdc: "10000" });

    expect(out.validInput).toBe(true);
    expect(out.tokensMintedUnits).toBe(1000n * UNIT);
    expect(out.tokensMinted).toBe(1000);
    expect(out.zeroTokensWarning).toBe(false);
    expect(out.belowMinTicket).toBe(false);
    expect(out.exceedsRemainingCapacity).toBe(false);
    // 1,000 / 5,000 = 20%; 1,000 / 20,000 = 5%
    expect(out.poolShareAtMinPct).toBeCloseTo(20, 6);
    expect(out.poolShareAtMaxPct).toBeCloseTo(5, 6);
    // 20% of 20,000 = 4,000 USDC; 5% of 20,000 = 1,000 USDC
    expect(out.annualDividendAtMinUsdc).toBeCloseTo(4000, 6);
    expect(out.annualDividendAtMaxUsdc).toBeCloseTo(1000, 6);
    expect(CALCULATOR_DISCLAIMER).toContain("Illustrative only");
    expect(CALCULATOR_DISCLAIMER).toContain("not guaranteed");
  });

  it("flags integer truncation down to 0 tokens when contribution * UNIT < price", () => {
    // Price = 100,000,000 USDC -> 1 stroop contribution * 10^7 / (10^8 * 10^7) = 0 tokens
    const out = calculateRaiseShare({
      ...baseInput,
      priceUnits: 100_000_000n * UNIT,
      contributionUsdc: "0.0000001",
    });

    expect(out.validInput).toBe(true);
    expect(out.tokensMintedUnits).toBe(0n);
    expect(out.zeroTokensWarning).toBe(true);
  });

  it("flags contributions below min_ticket and above remaining raise capacity", () => {
    const tooSmall = calculateRaiseShare({ ...baseInput, contributionUsdc: "200" });
    expect(tooSmall.belowMinTicket).toBe(true);
    expect(tooSmall.exceedsRemainingCapacity).toBe(false);

    const tooLarge = calculateRaiseShare({ ...baseInput, contributionUsdc: "60000" });
    expect(tooLarge.belowMinTicket).toBe(false);
    expect(tooLarge.exceedsRemainingCapacity).toBe(true);
    expect(tooLarge.remainingCapacityUnits).toBe(50_000n * UNIT);
  });

  it("handles zero, blank, and invalid inputs gracefully", () => {
    const zero = calculateRaiseShare({ ...baseInput, contributionUsdc: "0", annualNetProfitUsdc: "" });
    expect(zero.validInput).toBe(true);
    expect(zero.tokensMinted).toBe(0);
    expect(zero.zeroTokensWarning).toBe(false);
    expect(zero.belowMinTicket).toBe(false);
    expect(zero.annualDividendAtMinUsdc).toBeNull();
    expect(zero.annualDividendAtMaxUsdc).toBeNull();

    const invalid = calculateRaiseShare({ ...baseInput, contributionUsdc: "-50" });
    expect(invalid.validInput).toBe(false);
    expect(invalid.poolShareAtMinPct).toBeNull();

    const nanInput = calculateRaiseShare({ ...baseInput, contributionUsdc: "abc" });
    expect(nanInput.validInput).toBe(false);
  });

  it("formats dividend range as a single value when min and max raise dividends are equal", () => {
    const fmt2 = (v: number) =>
      v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    expect(formatDividendRange(1000, 4000, fmt2)).toEqual({
      text: "1,000.00–4,000.00",
      isRange: true,
    });
    expect(formatDividendRange(1000, 1000, fmt2)).toEqual({
      text: "1,000.00",
      isRange: false,
    });
    expect(formatDividendRange(0, 0, fmt2)).toEqual({
      text: "0.00",
      isRange: false,
    });
    expect(formatDividendRange(null, null, fmt2)).toEqual({
      text: "—",
      isRange: false,
    });
  });
});
