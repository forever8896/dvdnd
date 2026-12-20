import { afterEach, describe, expect, it, vi } from "vitest";
import {
  chRecord,
  COUNTRY_SOURCE,
  lookupById,
  normalizeSwissUid,
  searchRegistries,
} from "./registries";

vi.mock("server-only", () => ({}));

// Recorded fixture from POST https://www.zefix.ch/ZefixREST/api/v1/firm/search.json
const ZEFIX_SEARCH_FIXTURE = {
  list: [
    {
      name: "Clos Bercher SA",
      ehraid: 398473,
      uid: "CHE106854797",
      uidFormatted: "CHE-106.854.797",
      chid: "CH55001006409",
      chidFormatted: "CH-550-0100640-9",
      legalSeatId: 5512,
      legalSeat: "Bercher",
      registerOfficeId: 550,
      legalFormId: 3,
      status: "EXISTIEREND",
      rabId: 0,
      shabDate: "2025-06-13",
      deleteDate: null,
      cantonalExcerptWeb:
        "https://prestations.vd.ch/pub/101266/extract?lang=FR&companyOfsUid=CHE-106.854.797",
    },
    {
      name: "Beverage Partners Worldwide (Europe) AG",
      ehraid: 460699,
      uid: "CHE103672337",
      uidFormatted: "CHE-103.672.337",
      chid: "CH02030219914",
      chidFormatted: "CH-020-3021991-4",
      legalSeatId: 261,
      legalSeat: "Zürich",
      registerOfficeId: 20,
      legalFormId: 3,
      status: "GELOESCHT",
      rabId: 0,
      shabDate: "2012-06-21",
      deleteDate: "2012-06-21",
      cantonalExcerptWeb:
        "https://zh.chregister.ch/cr-portal/auszug/zefix.xhtml?uid=CHE-103.672.337&lang=de&shabdatum=20120621",
    },
    {
      name: "Beispiel Holding AG in Liquidation",
      ehraid: 999001,
      uid: "CHE123456789",
      uidFormatted: "CHE-123.456.789",
      legalSeat: "Zug",
      status: "IN_LIQUIDATION",
      cantonalExcerptWeb: null,
    },
  ],
  hasMoreResults: false,
  offset: 0,
  maxEntries: 50,
  maxOffset: null,
};

const ZEFIX_UID_FIXTURE = {
  list: [ZEFIX_SEARCH_FIXTURE.list[0]],
  hasMoreResults: false,
  offset: 0,
  maxEntries: 50,
  maxOffset: null,
};

describe("Switzerland ZEFIX company register (#70)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps COUNTRY_SOURCE 756 to ch and normalizes Swiss UIDs", () => {
    expect(COUNTRY_SOURCE[756]).toBe("ch");
    expect(normalizeSwissUid("CHE-106.854.797")).toBe("CHE-106.854.797");
    expect(normalizeSwissUid("CHE106854797")).toBe("CHE-106.854.797");
    expect(normalizeSwissUid("che 106 854 797")).toBe("CHE-106.854.797");
    expect(normalizeSwissUid("not-a-uid")).toBeNull();
  });

  it("maps active, deleted, and liquidation records with cantonal or ZEFIX fallback URLs", () => {
    const activeRec = chRecord(ZEFIX_SEARCH_FIXTURE.list[0]);
    expect(activeRec).toMatchObject({
      key: "ch:CHE-106.854.797",
      source: "ch",
      registry: "ZEFIX (Switzerland)",
      id: "CHE-106.854.797",
      idLabel: "UID",
      name: "Clos Bercher SA",
      country: 756,
      city: "Bercher",
      active: true,
      url: "https://prestations.vd.ch/pub/101266/extract?lang=FR&companyOfsUid=CHE-106.854.797",
    });

    const deletedRec = chRecord(ZEFIX_SEARCH_FIXTURE.list[1]);
    expect(deletedRec.active).toBe(false);
    expect(deletedRec.city).toBe("Zürich");

    const liqRec = chRecord(ZEFIX_SEARCH_FIXTURE.list[2]);
    expect(liqRec.active).toBe(false);
    expect(liqRec.url).toBe("https://www.zefix.ch/en/search/entity/list/firm/999001");
  });

  it("supports searchRegistries (country=756) for name and UID queries and lookupById('ch', uid)", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("zefix.ch/ZefixREST/api/v1/firm/search.json")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as { name?: string };
        if (body.name === "CHE-106.854.797") {
          return Response.json(ZEFIX_UID_FIXTURE);
        }
        return Response.json(ZEFIX_SEARCH_FIXTURE);
      }
      if (url.includes("api.gleif.org")) {
        return Response.json({ data: [] });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    // Name search prioritizes active EXISTIEREND firms over GELOESCHT/IN_LIQUIDATION.
    const byName = await searchRegistries("Clos Bercher", 756);
    expect(byName.failed).toEqual([]);
    expect(byName.results[0]?.key).toBe("ch:CHE-106.854.797");
    expect(byName.results[0]?.active).toBe(true);

    // UID search with unformatted CHE106854797 normalizes before calling ZEFIX.
    const byUid = await searchRegistries("CHE106854797", 756);
    expect(byUid.failed).toEqual([]);
    expect(byUid.results).toHaveLength(1);
    expect(byUid.results[0]?.id).toBe("CHE-106.854.797");

    // Direct lookupById works with both compact and formatted UIDs.
    const lookedUp = await lookupById("ch", "CHE106854797");
    expect(lookedUp).not.toBeNull();
    expect(lookedUp?.name).toBe("Clos Bercher SA");
    expect(lookedUp?.country).toBe(756);
  });
});
