import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COUNTRY_SOURCE,
  chRecord,
  lookupById,
  normalizeSwissUid,
  searchRegistries,
  type ChZefixFirm,
} from "./registries";

vi.mock("server-only", () => ({}));

// Recorded fixtures from POST https://www.zefix.ch/ZefixREST/api/v1/firm/search.json
const SYGNUM_FIRM: ChZefixFirm = {
  name: "Sygnum Bank AG",
  ehraid: 1349697,
  uid: "CHE134733288",
  uidFormatted: "CHE-134.733.288",
  chid: "CH02030460232",
  chidFormatted: "CH-020-3046023-2",
  legalSeat: "Zürich",
  status: "EXISTIEREND",
  deleteDate: null,
  cantonalExcerptWeb: "https://zh.chregister.ch/cr-portal/auszug/auszug.xhtml?uid=CHE-134.733.288",
};

const ABB_FIRM: ChZefixFirm = {
  name: "ABB Ltd",
  ehraid: 460530,
  uid: "CHE101049653",
  uidFormatted: "CHE-101.049.653",
  chid: "CH02030216152",
  chidFormatted: "CH-020-3021615-2",
  legalSeat: "Zürich",
  status: "EXISTIEREND",
  deleteDate: null,
  cantonalExcerptWeb: "https://zh.chregister.ch/cr-portal/auszug/auszug.xhtml?uid=CHE-101.049.653",
};

const LIQUIDATION_FIRM: ChZefixFirm = {
  name: "Die Des GmbH in Liquidation",
  ehraid: 1414544,
  uid: "CHE183681254",
  uidFormatted: "CHE-183.681.254",
  chid: "CH32040876666",
  chidFormatted: "CH-320-4087666-6",
  legalSeat: "Rapperswil-Jona",
  status: "IN_AUFLOESUNG",
  deleteDate: null,
  cantonalExcerptWeb: "https://sg.chregister.ch/cr-portal/auszug/auszug.xhtml?uid=CHE-183.681.254",
};

const DELETED_FIRM: ChZefixFirm = {
  name: "4Pmarketing - M. Abbamonte",
  ehraid: 941566,
  uid: "CHE114810431",
  uidFormatted: "CHE-114.810.431",
  chid: "CH40010311233",
  chidFormatted: "CH-400-1031123-3",
  legalSeat: "Rudolfstetten-Friedlisberg",
  status: "GELOESCHT",
  deleteDate: "2020-03-16",
  cantonalExcerptWeb: "https://ag.chregister.ch/cr-portal/auszug/zefix.xhtml?uid=CHE-114.810.431&lang=de&shabdatum=20200316",
};

const HISTORICAL_NO_UID_FIRM: ChZefixFirm = {
  name: "Intagro Auslandsbesitz AG, in Liquidatione",
  ehraid: 1105289,
  uid: "            ",
  uidFormatted: null,
  chid: "CH35030091676",
  chidFormatted: "CH-350-3009167-6",
  legalSeat: "Chur",
  status: "GELOESCHT",
  deleteDate: "1992-02-07",
  cantonalExcerptWeb: null,
};

const FUZZY_FALLBACK_FIRM: ChZefixFirm = {
  name: "CHEMAM - 999",
  ehraid: 870607,
  uid: "CHE113593998",
  uidFormatted: "CHE-113.593.998",
  chid: "CH07310178566",
  chidFormatted: "CH-073-1017856-6",
  legalSeat: "Biel/Bienne",
  status: "GELOESCHT",
  deleteDate: "2010-04-28",
  cantonalExcerptWeb: "https://be.chregister.ch/cr-portal/auszug/zefix.xhtml?uid=CHE-113.593.998&lang=de&shabdatum=20100428",
};

const NESTLE_AG_FIRM: ChZefixFirm = {
  name: "Nestlé AG",
  ehraid: 126286,
  uid: "CHE105909036",
  uidFormatted: "CHE-105.909.036",
  chid: "CH17030010013",
  chidFormatted: "CH-170-3001001-3",
  legalSeat: "Cham",
  status: "EXISTIEREND",
  deleteDate: null,
  cantonalExcerptWeb: "https://zg.chregister.ch/cr-portal/auszug/auszug.xhtml?uid=CHE-105.909.036",
};

const NESTLE_SA_FIRM: ChZefixFirm = {
  name: "Nestlé S.A.",
  ehraid: 126288,
  uid: "CHE105909036",
  uidFormatted: "CHE-105.909.036",
  chid: "CH55000672935",
  chidFormatted: "CH-550-0067293-5",
  legalSeat: "Vevey",
  status: "EXISTIEREND",
  deleteDate: null,
  cantonalExcerptWeb: "https://prestations.vd.ch/pub/101266/extract?lang=FR&companyOfsUid=CHE-105.909.036",
};

const ZEFIX_NORESULT_404 = {
  error: {
    code: "API.ZFR.SEARCH.NORESULT",
    title: "API.SEARCH.TITLE.NORESULT",
    message: null,
    suggestion: "API.HINT.SEARCH.SUGGESTION.CHANGEFILTER",
    internal_message: null,
  },
};

describe("Switzerland ZEFIX open REST API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps COUNTRY_SOURCE 756 to ch and normalizes Swiss UIDs", () => {
    expect(COUNTRY_SOURCE[756]).toBe("ch");
    expect(normalizeSwissUid("CHE-101.049.653")).toBe("CHE-101.049.653");
    expect(normalizeSwissUid("CHE101049653")).toBe("CHE-101.049.653");
    expect(normalizeSwissUid(" che 134 733 288 ")).toBe("CHE-134.733.288");
    expect(normalizeSwissUid("che-183-681-254")).toBe("CHE-183.681.254");
    expect(normalizeSwissUid("CHE-000.000.000")).toBeNull();
    expect(normalizeSwissUid("CHE-101.049.65")).toBeNull();
    expect(normalizeSwissUid("Sygnum Bank")).toBeNull();
  });

  it("normalizes live ZEFIX fixtures across active, liquidation, deleted, and url fallback cases", () => {
    const sygnum = chRecord(SYGNUM_FIRM);
    expect(sygnum).toMatchObject({
      key: "ch:CHE-134.733.288",
      source: "ch",
      registry: "ZEFIX (Swiss Commercial Register)",
      id: "CHE-134.733.288",
      idLabel: "UID",
      name: "Sygnum Bank AG",
      country: 756,
      city: "Zürich",
      active: true,
      url: "https://zh.chregister.ch/cr-portal/auszug/auszug.xhtml?uid=CHE-134.733.288",
    });

    const inLiquidation = chRecord(LIQUIDATION_FIRM);
    expect(inLiquidation).toMatchObject({
      key: "ch:CHE-183.681.254",
      city: "Rapperswil-Jona",
      active: false,
    });

    const deleted = chRecord(DELETED_FIRM);
    expect(deleted).toMatchObject({
      key: "ch:CHE-114.810.431",
      city: "Rudolfstetten-Friedlisberg",
      active: false,
    });

    const fallbackWithEhraid = chRecord({ ...ABB_FIRM, cantonalExcerptWeb: null });
    expect(fallbackWithEhraid?.url).toBe("https://www.zefix.ch/en/search/entity/list/firm/460530");

    const fallbackWithoutEhraid = chRecord({ ...ABB_FIRM, cantonalExcerptWeb: "  ", ehraid: null });
    expect(fallbackWithoutEhraid?.url).toBe("https://www.zefix.ch/en/search/entity/list?name=CHE-101.049.653");

    expect(chRecord(HISTORICAL_NO_UID_FIRM)).toBeNull();
    expect(chRecord({ ...ABB_FIRM, name: "   " })).toBeNull();
  });

  it("supports searchRegistries (country=756) for name search, formatted/unformatted UIDs, and all-country search", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://www.zefix.ch/ZefixREST/api/v1/firm/search.json") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { name?: string };
        if (body.name === "Sygnum Bank") {
          return Response.json({ list: [SYGNUM_FIRM] });
        }
        if (body.name === "Nestlé S.A.") {
          return Response.json({ list: [NESTLE_AG_FIRM, NESTLE_SA_FIRM] });
        }
        if (body.name === "CHE-101.049.653") {
          return Response.json({ list: [ABB_FIRM] });
        }
        if (body.name === "Liquidation") {
          return Response.json({ list: [LIQUIDATION_FIRM, DELETED_FIRM, ABB_FIRM] });
        }
        return Response.json(ZEFIX_NORESULT_404, { status: 404 });
      }
      if (url.includes("api.gleif.org")) {
        return Response.json({ data: [] });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const byName = await searchRegistries("Sygnum Bank", 756);
    expect(byName.failed).toEqual([]);
    expect(byName.results).toHaveLength(1);
    expect(byName.results[0]?.key).toBe("ch:CHE-134.733.288");

    const zefixCall = fetchMock.mock.calls.find(([u]) => String(u).includes("zefix.ch"));
    expect(zefixCall?.[1]?.method).toBe("POST");
    expect(JSON.parse(String(zefixCall?.[1]?.body))).toEqual({
      name: "Sygnum Bank",
      activeOnly: false,
      maxEntries: 6,
    });

    const byFormattedUid = await searchRegistries("CHE-101.049.653", 756);
    expect(byFormattedUid.failed).toEqual([]);
    expect(byFormattedUid.results[0]?.key).toBe("ch:CHE-101.049.653");

    fetchMock.mockClear();
    const byUnformattedUid = await searchRegistries("CHE101049653", 756);
    expect(byUnformattedUid.failed).toEqual([]);
    expect(byUnformattedUid.results[0]?.key).toBe("ch:CHE-101.049.653");
    const uidCall = fetchMock.mock.calls.find(([u]) => String(u).includes("zefix.ch"));
    expect(JSON.parse(String(uidCall?.[1]?.body))).toEqual({
      name: "CHE-101.049.653",
      activeOnly: false,
      maxEntries: 6,
    });

    const mixedStatus = await searchRegistries("Liquidation", 756);
    expect(mixedStatus.results.map((r) => [r.key, r.active])).toEqual([
      ["ch:CHE-183.681.254", false],
      ["ch:CHE-114.810.431", false],
      ["ch:CHE-101.049.653", true],
    ].sort((a, b) => Number(b[1]) - Number(a[1])));

    fetchMock.mockClear();
    const allCountries = await searchRegistries("Sygnum Bank");
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("zefix.ch"))).toBe(true);
    expect(allCountries.results.some((r) => r.key === "ch:CHE-134.733.288")).toBe(true);

    // Trims whitespace, sends UTF-8 header, preserves accents, and deduplicates dual-seat UIDs preferring exact name
    fetchMock.mockClear();
    const accented = await searchRegistries("  Nestlé S.A.  ", 756);
    expect(accented.failed).toEqual([]);
    expect(accented.results).toHaveLength(1);
    expect(accented.results[0]).toMatchObject({
      key: "ch:CHE-105.909.036",
      name: "Nestlé S.A.",
      city: "Vevey",
    });
    const nestleCall = fetchMock.mock.calls.find(([u]) => String(u).includes("zefix.ch"));
    expect((nestleCall?.[1]?.headers as Record<string, string>)?.["content-type"]).toBe("application/json; charset=utf-8");
    expect(JSON.parse(String(nestleCall?.[1]?.body))).toEqual({
      name: "Nestlé S.A.",
      activeOnly: false,
      maxEntries: 6,
    });

    // Short (<2 chars) and empty/whitespace queries skip ZEFIX without HTTP 400
    fetchMock.mockClear();
    expect(await searchRegistries("a", 756)).toEqual({ results: [], failed: [] });
    expect(await searchRegistries("   ", 756)).toEqual({ results: [], failed: [] });
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("zefix.ch"))).toBe(false);
  });

  it("supports lookupById('ch', uid) with exact UID matching", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://www.zefix.ch/ZefixREST/api/v1/firm/search.json") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { name?: string };
        if (body.name === "CHE-101.049.653") {
          return Response.json({ list: [ABB_FIRM] });
        }
        if (body.name === "CHE-114.810.431") {
          return Response.json({ list: [DELETED_FIRM] });
        }
        if (body.name === "CHE-999.999.999") {
          return Response.json({ list: [FUZZY_FALLBACK_FIRM] });
        }
      }
      return Response.json(ZEFIX_NORESULT_404, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const formatted = await lookupById("ch", "CHE-101.049.653");
    expect(formatted).toMatchObject({
      key: "ch:CHE-101.049.653",
      id: "CHE-101.049.653",
      name: "ABB Ltd",
      country: 756,
      active: true,
    });

    const unformatted = await lookupById("ch", "che101049653");
    expect(unformatted?.id).toBe("CHE-101.049.653");

    const spacedLower = await lookupById("ch", "  che 101 049 653  ");
    expect(spacedLower?.id).toBe("CHE-101.049.653");

    const deleted = await lookupById("ch", "CHE-114.810.431");
    expect(deleted?.active).toBe(false);

    // ZEFIX may return fuzzy name matches for a nonexistent UID; lookupById must verify exact UID match.
    const fuzzyMiss = await lookupById("ch", "CHE-999.999.999");
    expect(fuzzyMiss).toBeNull();

    fetchMock.mockClear();
    const invalidUid = await lookupById("ch", "not-a-uid");
    expect(invalidUid).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("handles 404 empty results, HTTP errors, rate limits, and malformed JSON gracefully", async () => {
    const gleifOk = Response.json({ data: [] });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes("zefix.ch") ? Response.json(ZEFIX_NORESULT_404, { status: 404 }) : gleifOk.clone(),
      ),
    );
    expect(await searchRegistries("Nonexistent AG", 756)).toEqual({ results: [], failed: [] });
    expect(await lookupById("ch", "CHE-123.456.789")).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes("zefix.ch") ? new Response("Too Many Requests", { status: 429 }) : gleifOk.clone(),
      ),
    );
    expect(await searchRegistries("ABB", 756)).toEqual({ results: [], failed: ["ch"] });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes("zefix.ch") ? new Response("Internal Server Error", { status: 500 }) : gleifOk.clone(),
      ),
    );
    expect(await searchRegistries("ABB", 756)).toEqual({ results: [], failed: ["ch"] });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes("zefix.ch") ? new Response("{not-json", { status: 200 }) : gleifOk.clone(),
      ),
    );
    expect(await searchRegistries("ABB", 756)).toEqual({ results: [], failed: ["ch"] });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes("zefix.ch") ? Response.json({ list: null }) : gleifOk.clone(),
      ),
    );
    expect(await searchRegistries("ABB", 756)).toEqual({ results: [], failed: [] });
  });
});
