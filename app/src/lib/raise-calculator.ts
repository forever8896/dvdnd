// Pure math helper for the interactive investor share & dividend calculator on /raise/[id].
// Mirrors the offering contract's exact integer token-minting formula:
//   tokens_minted = contribution * UNIT / price

import { fromUnits, parseUnits } from "./chain";
import { UNIT } from "./config";

export interface RaiseCalculatorInput {
  /** User-entered investment commitment in USDC (decimal string or number). */
  contributionUsdc: string | number;
  /** Fixed share price in 7-decimal units. */
  priceUnits: bigint;
  /** Minimum raise target in 7-decimal USDC units. */
  minRaiseUnits: bigint;
  /** Maximum raise cap in 7-decimal USDC units. */
  maxRaiseUnits: bigint;
  /** Amount already raised in 7-decimal USDC units. */
  raisedUnits: bigint;
  /** Minimum ticket size in 7-decimal USDC units (0n if none). */
  minTicketUnits: bigint;
  /** Committed share of audited yearly net profit in basis points (e.g. 1500 = 15%). */
  payoutBps: number;
  /** Hypothetical annual net profit in USD/USDC (empty/null/invalid skips dividend preview). */
  annualNetProfitUsdc: string | number | null | undefined;
}

export interface RaiseCalculatorOutput {
  validInput: boolean;
  contributionUnits: bigint;
  remainingCapacityUnits: bigint;
  /** Exact tokens minted in 7-decimal units (`contribution * UNIT / price`). */
  tokensMintedUnits: bigint;
  /** Tokens minted as a JS number for display. */
  tokensMinted: number;
  /** True when a positive contribution truncates down to 0 token units. */
  zeroTokensWarning: boolean;
  /** True when a positive contribution is below the raise's min_ticket. */
  belowMinTicket: boolean;
  /** True when a positive contribution exceeds remaining capacity (`max_raise - raised`). */
  exceedsRemainingCapacity: boolean;
  /** Implied percentage of the profit pool if the raise closes at min_raise (0..100). */
  poolShareAtMinPct: number | null;
  /** Implied percentage of the profit pool if the raise closes at max_raise (0..100). */
  poolShareAtMaxPct: number | null;
  /** Hypothetical annual USDC dividend at min_raise, or null if net profit is blank/invalid. */
  annualDividendAtMinUsdc: number | null;
  /** Hypothetical annual USDC dividend at max_raise, or null if net profit is blank/invalid. */
  annualDividendAtMaxUsdc: number | null;
}

export const CALCULATOR_DISCLAIMER =
  "Illustrative only — dividends depend on audited net profit and are not guaranteed.";

/**
 * Formats the illustrative annual dividend range across [max_raise, min_raise].
 * Collapses to a single value when both ends format identically (e.g. min === max or zero).
 */
export function formatDividendRange(
  atMaxRaiseUsdc: number | null,
  atMinRaiseUsdc: number | null,
  formatAmount: (value: number) => string,
): { text: string; isRange: boolean } {
  if (atMaxRaiseUsdc === null || atMinRaiseUsdc === null) {
    return { text: "—", isRange: false };
  }
  const low = formatAmount(atMaxRaiseUsdc);
  const high = formatAmount(atMinRaiseUsdc);
  if (low === high) {
    return { text: low, isRange: false };
  }
  return { text: `${low}–${high}`, isRange: true };
}

function parseNonNegativeUnits(raw: string | number): bigint | null {
  const s = typeof raw === "number" ? (Number.isFinite(raw) ? raw.toFixed(7) : "") : raw.trim();
  if (!s) return null;
  if (!/^\d+(?:\.\d*)?$/.test(s)) return null;
  const normalized = s.endsWith(".") ? s.slice(0, -1) : s;
  const [whole, frac = ""] = normalized.split(".");
  const truncated = frac.length > 7 ? `${whole}.${frac.slice(0, 7)}` : normalized;
  try {
    const units = parseUnits(truncated);
    return units >= 0n ? units : null;
  } catch {
    return null;
  }
}

function parseNonNegativeNumber(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const s = typeof raw === "number" ? (Number.isFinite(raw) ? String(raw) : "") : raw.trim();
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export function calculateRaiseShare(input: RaiseCalculatorInput): RaiseCalculatorOutput {
  const remainingCapacityUnits =
    input.maxRaiseUnits > input.raisedUnits ? input.maxRaiseUnits - input.raisedUnits : 0n;

  const parsedContribution = parseNonNegativeUnits(input.contributionUsdc);
  if (parsedContribution === null || input.priceUnits <= 0n) {
    return {
      validInput: false,
      contributionUnits: 0n,
      remainingCapacityUnits,
      tokensMintedUnits: 0n,
      tokensMinted: 0,
      zeroTokensWarning: false,
      belowMinTicket: false,
      exceedsRemainingCapacity: false,
      poolShareAtMinPct: null,
      poolShareAtMaxPct: null,
      annualDividendAtMinUsdc: null,
      annualDividendAtMaxUsdc: null,
    };
  }

  const contributionUnits = parsedContribution;
  // Exact integer division matching Soroban's offering contract (`contribution * TOKEN_UNIT / price`).
  const tokensMintedUnits = (contributionUnits * UNIT) / input.priceUnits;
  const tokensMinted = fromUnits(tokensMintedUnits);

  const zeroTokensWarning = contributionUnits > 0n && tokensMintedUnits === 0n;
  const belowMinTicket =
    input.minTicketUnits > 0n && contributionUnits > 0n && contributionUnits < input.minTicketUnits;
  const exceedsRemainingCapacity =
    contributionUnits > 0n && contributionUnits > remainingCapacityUnits;

  const minSupplyUnits = (input.minRaiseUnits * UNIT) / input.priceUnits;
  const maxSupplyUnits = (input.maxRaiseUnits * UNIT) / input.priceUnits;

  const sharePct = (supplyUnits: bigint): number | null => {
    if (supplyUnits <= 0n) return null;
    if (tokensMintedUnits === 0n) return 0;
    const pct = (Number(tokensMintedUnits) / Number(supplyUnits)) * 100;
    return Math.min(100, Math.max(0, pct));
  };

  const poolShareAtMinPct = sharePct(minSupplyUnits);
  const poolShareAtMaxPct = sharePct(maxSupplyUnits);

  const netProfit = parseNonNegativeNumber(input.annualNetProfitUsdc);
  const payoutFraction = Math.max(0, input.payoutBps) / 10_000;
  const annualPool = netProfit !== null ? netProfit * payoutFraction : null;

  const annualDividendAtMinUsdc =
    annualPool !== null && poolShareAtMinPct !== null
      ? annualPool * (poolShareAtMinPct / 100)
      : null;
  const annualDividendAtMaxUsdc =
    annualPool !== null && poolShareAtMaxPct !== null
      ? annualPool * (poolShareAtMaxPct / 100)
      : null;

  return {
    validInput: true,
    contributionUnits,
    remainingCapacityUnits,
    tokensMintedUnits,
    tokensMinted,
    zeroTokensWarning,
    belowMinTicket,
    exceedsRemainingCapacity,
    poolShareAtMinPct,
    poolShareAtMaxPct,
    annualDividendAtMinUsdc,
    annualDividendAtMaxUsdc,
  };
}
