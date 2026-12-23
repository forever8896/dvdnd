// Factual data & metadata formatting for dynamic `/raise/[id]` OpenGraph cards.
// Keeps all copy strictly factual (no promotional or guaranteed-return language)
// and degrades gracefully when RPC is unreachable or a raise ID is unknown.

import type { Metadata } from "next";
import {
  countryName,
  displayStatus,
  Exemption,
  fromUnits,
  getListing,
  type Listing,
} from "./chain";
import { shareAsset } from "./compliance";

const EXEMPTION_BADGE: Record<Exemption, string> = {
  [Exemption.RegS]: "Reg S",
  [Exemption.RegD506c]: "506(c)",
  [Exemption.RegSAnd506c]: "Reg S + 506(c)",
};

export interface RaiseCardData {
  available: boolean;
  raiseId: number | null;
  companyName: string;
  tokenCode: string;
  priceUsdc: string;
  exemptionBadge: string;
  profitSharePct: string;
  raisedUsdc: string;
  minTargetUsdc: string;
  maxTargetUsdc: string;
  /** 0..100 clamped progress relative to max_raise. */
  progressPct: number;
  /** 0..100 clamped position of min_raise along the max_raise bar. */
  minMarkerPct: number;
  statusLabel: string;
  subtitle: string;
}

function fmtUsd(amount: number, decimals = 0): string {
  return amount.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function clampPct(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 100) return 100;
  return Math.round(value * 10) / 10;
}

export function formatRaiseCardData(listing: Listing, tokenCode?: string | null): RaiseCardData {
  const { raise, company, profile } = listing;
  const raised = fromUnits(raise.raised);
  const minTarget = fromUnits(raise.min_raise);
  const maxTarget = fromUnits(raise.max_raise);
  const price = fromUnits(raise.price);
  const payoutPct = company.payout_bps / 100;
  const code = tokenCode?.trim() || `RAISE-${raise.id}`;

  const progressPct = maxTarget > 0 ? clampPct((raised / maxTarget) * 100) : 0;
  const minMarkerPct = maxTarget > 0 ? clampPct((minTarget / maxTarget) * 100) : 0;

  const country = countryName(company.country);
  const subtitleParts = [country, profile.sector, profile.city].filter(Boolean);

  return {
    available: true,
    raiseId: raise.id,
    companyName: company.name,
    tokenCode: code,
    priceUsdc: `${fmtUsd(price, 2)} USDC`,
    exemptionBadge: EXEMPTION_BADGE[raise.terms.exemption],
    profitSharePct: `${payoutPct % 1 === 0 ? payoutPct.toFixed(0) : payoutPct.toFixed(1)}%`,
    raisedUsdc: `${fmtUsd(raised)} USDC`,
    minTargetUsdc: `${fmtUsd(minTarget)} USDC`,
    maxTargetUsdc: `${fmtUsd(maxTarget)} USDC`,
    progressPct,
    minMarkerPct,
    statusLabel: displayStatus(raise),
    subtitle: subtitleParts.join(" · "),
  };
}

export function fallbackRaiseCardData(rawId: string): RaiseCardData {
  const parsed = Number(rawId);
  const validId = Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  return {
    available: false,
    raiseId: validId,
    companyName: validId ? `Raise #${validId}` : "dvdnd Raise",
    tokenCode: "—",
    priceUsdc: "—",
    exemptionBadge: "On-chain offering",
    profitSharePct: "—",
    raisedUsdc: "—",
    minTargetUsdc: "—",
    maxTargetUsdc: "—",
    progressPct: 0,
    minMarkerPct: 0,
    statusLabel: "On Stellar",
    subtitle: "Fixed-price profit-share offering · Stellar",
  };
}

/**
 * Short-TTL Cache-Control header for dynamic raise OG images.
 * Prevents Next.js from caching mutable raise progress or transient RPC fallbacks as immutable.
 */
export function ogImageCacheControl(available: boolean): string {
  return available
    ? "public, max-age=60, s-maxage=60, stale-while-revalidate=300"
    : "public, max-age=15, s-maxage=15";
}

export interface LoadRaiseCardDeps {
  fetchListing?: (id: number) => Promise<Listing>;
  fetchTokenCode?: (token: string) => Promise<string | null>;
}

export async function loadRaiseCardData(
  rawId: string,
  deps: LoadRaiseCardDeps = {},
): Promise<RaiseCardData> {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return fallbackRaiseCardData(rawId);
  }
  const fetchListing = deps.fetchListing ?? getListing;
  const fetchTokenCode =
    deps.fetchTokenCode ??
    (async (token: string) => {
      try {
        const asset = await shareAsset(token);
        return asset.code;
      } catch {
        return null;
      }
    });

  try {
    const listing = await fetchListing(id);
    const tokenCode = await fetchTokenCode(listing.raise.token).catch(() => null);
    return formatRaiseCardData(listing, tokenCode);
  } catch {
    return fallbackRaiseCardData(rawId);
  }
}

export function buildRaiseMetadata(card: RaiseCardData): Metadata {
  if (!card.available) {
    const title = card.raiseId ? `Raise #${card.raiseId}` : "Raise";
    const description = "Fixed-price on-chain profit-share offering terms on Stellar via dvdnd.";
    return {
      title,
      description,
      openGraph: {
        title: `${title} · dvdnd`,
        description,
        type: "website",
      },
      twitter: {
        card: "summary_large_image",
        title: `${title} · dvdnd`,
        description,
      },
    };
  }

  const title = `${card.companyName} (${card.tokenCode})`;
  const description = `${card.exemptionBadge} · ${card.priceUsdc} per token · ${card.profitSharePct} committed net profit share · ${card.raisedUsdc} of ${card.maxTargetUsdc} target.`;

  return {
    title,
    description,
    openGraph: {
      title: `${title} · dvdnd`,
      description,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} · dvdnd`,
      description,
    },
  };
}
