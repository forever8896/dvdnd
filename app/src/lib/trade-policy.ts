// Secondary trading feature flag & SEC 13 April 2026 self-custodial interface disclosures.
//
// See research_notes/broker-dealer-ats-risk.md (§ 1.3 and § 4):
// - Regulated deployments can disable hosted secondary order-book trading via
//   `NEXT_PUBLIC_TRADE_ENABLED=0` (mainnet defaults to disabled unless explicitly enabled).
// - Testnet demos default to enabled unless explicitly set to `0` / `false`.
// - When enabled, `/trade/[id]` displays prominent self-custodial disclosures covering
//   non-custodial execution, direct Stellar SDEX settlement, absence of routing/advice,
//   unregistered software-only status, software parameters, and fee transparency.

export interface TradeDisclosureItem {
  id: string;
  heading: string;
  body: string;
}

/**
 * Parses `NEXT_PUBLIC_TRADE_ENABLED`.
 * - `"1"` / `"true"` -> enabled
 * - `"0"` / `"false"` -> disabled
 * - unset -> enabled on testnet demos, disabled by default on mainnet/regulated deployments
 */
export function parseTradeEnabled(rawValue: string | undefined, isTestnet: boolean): boolean {
  const normalized = rawValue?.trim().toLowerCase();
  if (normalized === "1" || normalized === "true") return true;
  if (normalized === "0" || normalized === "false") return false;
  return isTestnet;
}

export const DISCOVER_PROFIT_SHARE_LABEL = "Committed profit share";

export type DiscoverRaiseStatus = "Open" | "Funded" | "Refunding" | "Trading";

/**
 * Maps a raise's display status for `/discover` according to `tradeEnabled`.
 * When secondary trading is disabled, succeeded/funded raises display as
 * `"Funded"` instead of `"Trading"` so they stay discoverable with neutral copy.
 */
export function discoverDisplayStatus(
  rawStatus: DiscoverRaiseStatus,
  tradeEnabled: boolean,
): DiscoverRaiseStatus {
  if (!tradeEnabled && rawStatus === "Trading") return "Funded";
  return rawStatus;
}

/**
 * Partitions `/discover` listings between the main raises grid and the optional
 * secondary trading tab. When `tradeEnabled` is `false`, funded/succeeded raises
 * stay in `raises` instead of disappearing with the hidden Trading tab.
 */
export function partitionDiscoverListings<T>(
  listings: readonly T[],
  getStatus: (item: T) => DiscoverRaiseStatus,
  tradeEnabled: boolean,
): { raises: T[]; trading: T[] } {
  if (!tradeEnabled) {
    return { raises: [...listings], trading: [] };
  }
  const raises: T[] = [];
  const trading: T[] = [];
  for (const item of listings) {
    if (getStatus(item) === "Trading") {
      trading.push(item);
    } else {
      raises.push(item);
    }
  }
  return { raises, trading };
}

export const SELF_CUSTODIAL_TRADE_BANNER =
  "Self-custodial software interface only — orders settle directly on Stellar SDEX from your own wallet ($0 dvdnd trading fees; not a broker-dealer or exchange).";

export const TRADE_DISABLED_NOTICE = {
  title: "Secondary order-book interface is disabled on this deployment",
  body: "Hosted secondary trading is turned off for this environment. Eligible share tokens remain freely transferable peer-to-peer after any lock-up period using your own self-custodial Stellar wallet or an authorized venue.",
} as const;

export const SELF_CUSTODIAL_TRADE_DISCLOSURES: readonly TradeDisclosureItem[] = [
  {
    id: "regulatory-status",
    heading: "Software interface only — not a broker-dealer or exchange",
    body: "dvdnd is open-source client software and is NOT registered with or regulated by the SEC, FINRA, or any EU national competent authority as a broker-dealer, national securities exchange, ATS, or MTF.",
  },
  {
    id: "non-custodial",
    heading: "Non-custodial execution & direct Stellar SDEX settlement",
    body: "You sign every transaction in your own self-custodial wallet. Orders are submitted directly to Stellar's decentralized order book (SDEX) via manageBuyOffer / manageSellOffer. dvdnd never holds user funds, private keys, or securities, and does not execute, match, or settle trades.",
  },
  {
    id: "no-routing-or-advice",
    heading: "No order routing, solicitation, or recommendation",
    body: "This page connects only to Stellar's native SDEX with no order-routing discretion, best-price claims, valuation, or investment advice. You choose your own order side, quantity, and limit price.",
  },
  {
    id: "parameters-and-affiliation",
    heading: "Pre-disclosed software parameters & contract scope",
    body: "Order-book reads display up to 20 price levels from Horizon and format quantities to 7 decimal places. Transfer eligibility is enforced on-chain by the open-source offering contract, which any unaffiliated Stellar wallet or interface can call on identical terms.",
  },
  {
    id: "fees",
    heading: "Fee transparency",
    body: "dvdnd charges $0 trading fees and receives no payment for order flow or transaction-based secondary compensation. Only standard Stellar network base fees apply (unless optional testnet fee sponsorship is active).",
  },
] as const;
