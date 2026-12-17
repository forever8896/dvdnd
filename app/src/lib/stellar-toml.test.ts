import { beforeEach, describe, expect, it, vi } from "vitest";
import { Exemption, RaiseState, type Listing } from "./chain";

const mockListListings = vi.fn<() => Promise<Listing[]>>();
const mockRead = vi.fn<(contractId: string, method: string) => Promise<string>>();

vi.mock("@/lib/chain", async () => {
  const actual = await vi.importActual<typeof import("./chain")>("./chain");
  return {
    ...actual,
    listListings: () => mockListListings(),
  };
});

vi.mock("@/lib/stellar", async () => {
  const actual = await vi.importActual<typeof import("./stellar")>("./stellar");
  return {
    ...actual,
    read: (contractId: string, method: string) => mockRead(contractId, method),
  };
});

import { GET } from "@/app/.well-known/stellar.toml/route";

type TomlValue = string | number | boolean;
type TomlTable = Record<string, TomlValue>;

function parseTomlValue(raw: string): TomlValue {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return JSON.parse(trimmed) as string;
  }
  throw new Error(`Unsupported TOML value: ${trimmed}`);
}

function parseStellarToml(toml: string): {
  root: TomlTable;
  documentation: TomlTable;
  currencies: TomlTable[];
} {
  const root: TomlTable = {};
  const documentation: TomlTable = {};
  const currencies: TomlTable[] = [];
  let section: "root" | "documentation" | "currency" = "root";

  for (const rawLine of toml.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line === "[DOCUMENTATION]") {
      section = "documentation";
      continue;
    }
    if (line === "[[CURRENCIES]]") {
      section = "currency";
      currencies.push({});
      continue;
    }
    const eq = line.indexOf("=");
    if (eq <= 0) throw new Error(`Invalid TOML line: ${line}`);
    const key = line.slice(0, eq).trim();
    const val = parseTomlValue(line.slice(eq + 1));
    if (section === "root") root[key] = val;
    else if (section === "documentation") documentation[key] = val;
    else currencies[currencies.length - 1]![key] = val;
  }

  return { root, documentation, currencies };
}

function makeListing(overrides: Partial<Listing> = {}): Listing {
  return {
    raise: {
      id: 1,
      company_id: 1,
      company: "C_COMP",
      token: "C_TOKEN_1",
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
        compliance: "G_COMPLIANCE",
      },
    },
    company: {
      id: 1,
      name: "Acme Robotics",
      country: 233,
      reg_no: "12345678",
      profile_uri: "",
      payout_bps: 1500,
      status: 1,
    } as unknown as Listing["company"],
    profile: {
      sector: "Robotics",
      netProfit: 100_000,
    } as unknown as Listing["profile"],
    ...overrides,
  };
}

describe("SEP-1 stellar.toml route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("parses as valid TOML and satisfies SEP-1 required fields and regulated currencies", async () => {
    mockListListings.mockResolvedValue([makeListing()]);
    mockRead.mockResolvedValue("ACME:GISSUER1234567890");

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");

    const text = await res.text();
    const parsed = parseStellarToml(text);

    expect(parsed.root.VERSION).toBe("2.0.0");
    expect(typeof parsed.root.NETWORK_PASSPHRASE).toBe("string");
    expect(parsed.documentation.ORG_NAME).toBe("dvdnd");
    expect(parsed.documentation.ORG_GITHUB).toBe("forever8896/dvdnd");

    expect(parsed.currencies).toHaveLength(1);
    const cur = parsed.currencies[0]!;
    expect(cur.code).toBe("ACME");
    expect(cur.issuer).toBe("GISSUER1234567890");
    expect(cur.is_asset_anchored).toBe(false);
    expect(cur.regulated).toBe(true);
    expect(cur.fixed_number).toBe(25);
    expect(String(cur.conditions)).toContain("AUTH_REQUIRED");
    expect(String(cur.conditions)).toContain("AUTH_REVOCABLE");
    expect(String(cur.conditions)).toContain("AUTH_CLAWBACK_ENABLED");
    expect(String(cur.conditions)).toContain("freeze or claw back");
  });

  it("handles open raises, all exemptions, newline/quote escaping, and invalid token names", async () => {
    const openRegD = makeListing({
      raise: {
        ...makeListing().raise,
        id: 2,
        token: "C_TOKEN_2",
        state: RaiseState.Open,
        terms: { ...makeListing().raise.terms, exemption: Exemption.RegD506c },
      },
      company: {
        ...makeListing().company,
        name: 'Beta "Labs"\nInc',
      } as unknown as Listing["company"],
    });
    const combined = makeListing({
      raise: {
        ...makeListing().raise,
        id: 3,
        token: "C_TOKEN_3",
        terms: { ...makeListing().raise.terms, exemption: Exemption.RegSAnd506c },
      },
    });
    const invalidToken = makeListing({
      raise: { ...makeListing().raise, id: 4, token: "C_TOKEN_BAD" },
    });

    mockListListings.mockResolvedValue([openRegD, combined, invalidToken]);
    mockRead.mockImplementation(async (token) => {
      if (token === "C_TOKEN_2") return "BETA:GISSUER2";
      if (token === "C_TOKEN_3") return "COMB:GISSUER3";
      return "MALFORMED_NO_COLON";
    });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/plain");
    const parsed = parseStellarToml(await res.text());

    expect(parsed.currencies).toHaveLength(2);
    expect(parsed.currencies[0]!.code).toBe("BETA");
    expect(parsed.currencies[0]!.is_unlimited).toBe(false);
    expect(parsed.currencies[0]!.regulated).toBe(true);
    expect(String(parsed.currencies[0]!.conditions)).toContain("Rule 506(c)");
    expect(parsed.currencies[1]!.code).toBe("COMB");
    expect(String(parsed.currencies[1]!.conditions)).toContain("Regulation S");
    expect(String(parsed.currencies[1]!.conditions)).toContain("Rule 506(c)");
  });

  it("still serves valid SEP-1 TOML when listListings fails", async () => {
    mockListListings.mockRejectedValue(new Error("RPC unavailable"));

    const res = await GET();
    expect(res.status).toBe(200);
    const parsed = parseStellarToml(await res.text());
    expect(parsed.root.VERSION).toBe("2.0.0");
    expect(parsed.currencies).toHaveLength(0);
  });
});
