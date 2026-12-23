"use client";

import { useMemo, useState } from "react";
import { fmt } from "@/components/ui";
import { fromUnits, type Listing } from "@/lib/chain";
import {
  CALCULATOR_DISCLAIMER,
  calculateRaiseShare,
  formatDividendRange,
} from "@/lib/raise-calculator";

function formatPct(pct: number | null): string {
  if (pct === null) return "—";
  if (pct === 0) return "0%";
  if (pct < 0.01) return "<0.01%";
  return `${pct.toFixed(2)}%`;
}

export function RaiseCalculator({ listing }: { listing: Listing }) {
  const r = listing.raise;
  const remainingUsdc = Math.max(0, fromUnits(r.max_raise - r.raised));
  const minTicketUsdc = fromUnits(r.terms.min_ticket);
  const defaultContribution = useMemo(() => {
    const base = minTicketUsdc > 0 ? minTicketUsdc : 100;
    const clamped = remainingUsdc > 0 ? Math.min(base, remainingUsdc) : base;
    return String(clamped);
  }, [minTicketUsdc, remainingUsdc]);

  const [contribution, setContribution] = useState(defaultContribution);
  const [annualProfit, setAnnualProfit] = useState(
    listing.profile.netProfit > 0 ? String(listing.profile.netProfit) : "",
  );

  const calc = useMemo(
    () =>
      calculateRaiseShare({
        contributionUsdc: contribution,
        priceUnits: r.price,
        minRaiseUnits: r.min_raise,
        maxRaiseUnits: r.max_raise,
        raisedUnits: r.raised,
        minTicketUnits: r.terms.min_ticket,
        payoutBps: listing.company.payout_bps,
        annualNetProfitUsdc: annualProfit,
      }),
    [contribution, annualProfit, r, listing.company.payout_bps],
  );

  const invalidContribution = contribution.trim().length > 0 && !calc.validInput;
  const contributionHasError =
    invalidContribution ||
    calc.belowMinTicket ||
    calc.exceedsRemainingCapacity ||
    calc.zeroTokensWarning;
  const dividendDisplay = formatDividendRange(
    calc.annualDividendAtMaxUsdc,
    calc.annualDividendAtMinUsdc,
    (v) => fmt(v, 2),
  );

  return (
    <section
      aria-labelledby="raise-calculator-heading"
      style={{
        background: "var(--surface)",
        padding: 18,
        borderTop: "2px solid var(--line)",
        display: "flex",
        flexDirection: "column",
        gap: 14,
      }}
    >
      <div>
        <div className="label">Investor calculator</div>
        <h3 id="raise-calculator-heading" className="h3" style={{ marginTop: 4 }}>
          Estimate share tokens &amp; profit-pool share
        </h3>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 14 }}>
        <label className="field" htmlFor="calc-contribution">
          <span>Investment amount</span>
          <span className="input-wrap" data-error={contributionHasError ? "true" : undefined}>
            <input
              id="calc-contribution"
              inputMode="decimal"
              value={contribution}
              onChange={(e) => setContribution(e.target.value)}
              aria-invalid={contributionHasError || undefined}
              aria-describedby="calc-contribution-help"
              placeholder="e.g. 500"
            />
            <span className="input-suffix">USDC</span>
          </span>
          <span id="calc-contribution-help" className="small">
            {minTicketUsdc > 0 ? `Min ticket ${fmt(minTicketUsdc, 2)} USDC · ` : ""}
            Remaining capacity {fmt(remainingUsdc, 2)} USDC
          </span>
        </label>

        <label className="field" htmlFor="calc-annual-profit">
          <span>Hypothetical annual net profit</span>
          <span className="input-wrap">
            <input
              id="calc-annual-profit"
              inputMode="decimal"
              value={annualProfit}
              onChange={(e) => setAnnualProfit(e.target.value)}
              aria-describedby="calc-profit-help"
              placeholder="Enter annual net profit"
            />
            <span className="input-suffix">USDC</span>
          </span>
          <span id="calc-profit-help" className="small">
            {listing.company.payout_bps / 100}% of net profit goes to the dividend pool.
          </span>
        </label>
      </div>

      {calc.zeroTokensWarning && (
        <div className="banner banner-red" role="status">
          <span>
            At {fmt(fromUnits(r.price), 2)} USDC per token, this amount rounds down to <b>0 share tokens</b>. Increase the amount to mint at least 1 token unit.
          </span>
        </div>
      )}

      {calc.belowMinTicket && (
        <div className="banner banner-amber" role="status">
          <span>
            Below this raise&apos;s minimum ticket of <b>{fmt(minTicketUsdc, 2)} USDC</b>.
          </span>
        </div>
      )}

      {calc.exceedsRemainingCapacity && (
        <div className="banner banner-amber" role="status" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <span>
            Exceeds remaining raise capacity of <b>{fmt(remainingUsdc, 2)} USDC</b>.
          </span>
          {remainingUsdc > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setContribution(String(remainingUsdc))}
            >
              Use remaining capacity
            </button>
          )}
        </div>
      )}

      <div
        className="grid-cells"
        aria-live="polite"
        style={{
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))",
          borderTop: "1px solid var(--hair)",
        }}
      >
        <div style={{ padding: "12px 14px" }}>
          <div className="label">Tokens minted</div>
          <div className="num" style={{ fontSize: 20, marginTop: 4 }}>
            {calc.validInput ? fmt(calc.tokensMinted, 4) : "—"}
          </div>
          <div className="small">at {fmt(fromUnits(r.price), 2)} USDC / token</div>
        </div>

        <div style={{ padding: "12px 14px" }}>
          <div className="label">Pool share at min raise</div>
          <div className="num" style={{ fontSize: 20, marginTop: 4 }}>
            {formatPct(calc.poolShareAtMinPct)}
          </div>
          <div className="small">if raise closes at {fmt(fromUnits(r.min_raise))} USDC</div>
        </div>

        <div style={{ padding: "12px 14px" }}>
          <div className="label">Pool share at max raise</div>
          <div className="num" style={{ fontSize: 20, marginTop: 4 }}>
            {formatPct(calc.poolShareAtMaxPct)}
          </div>
          <div className="small">if raise closes at {fmt(fromUnits(r.max_raise))} USDC</div>
        </div>

        <div style={{ padding: "12px 14px" }}>
          <div className="label">Illustrative annual dividend</div>
          <div className="num" style={{ fontSize: 20, marginTop: 4 }}>
            {dividendDisplay.text}
          </div>
          <div className="small">
            {calc.annualDividendAtMaxUsdc !== null && calc.annualDividendAtMinUsdc !== null
              ? dividendDisplay.isRange
                ? "USDC / yr (max to min raise)"
                : "USDC / yr"
              : "Enter annual profit above"}
          </div>
        </div>
      </div>

      <p className="small" style={{ margin: 0 }}>
        {CALCULATOR_DISCLAIMER}
      </p>
    </section>
  );
}
