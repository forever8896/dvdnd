import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COUNTRY_SOURCE,
  lookupById,
  normalizeKrs,
  pkdToNace,
  plRecord,
  searchRegistries,
  type PlKrsResponse,
} from "./registries";

vi.mock("server-only", () => ({}));

// Recorded fixture from https://api-krs.ms.gov.pl/api/krs/OdpisAktualny/0000006865?rejestr=P&format=json
const CD_PROJEKT_FIXTURE: PlKrsResponse = {
  odpis: {
    naglowekA: {
      numerKRS: "0000006865",
      dataRejestracjiWKRS: "06.04.2001",
      stanPozycji: 1,
    },
    dane: {
      dzial1: {
        danePodmiotu: {
          formaPrawna: "SPÓŁKA AKCYJNA",
          nazwa: "CD PROJEKT RED SPÓŁKA AKCYJNA",
        },
        siedzibaIAdres: {
          siedziba: { miejscowosc: "WARSZAWA" },
          adres: {
            ulica: "JAGIELLOŃSKA",
            nrDomu: "74",
            miejscowosc: "WARSZAWA",
            kodPocztowy: "03-301",
          },
          adresStronyInternetowej: "WWW.CDPROJEKT.COM",
        },
      },
      dzial3: {
        przedmiotDzialalnosci: {
          przedmiotPrzewazajacejDzialalnosci: [
            {
              opis: "DZIAŁALNOŚĆ W ZAKRESIE PROGRAMOWANIA GIER KOMPUTEROWYCH",
              kodDzial: "62",
              kodKlasa: "10",
              kodPodklasa: "A",
            },
          ],
        },
      },
      dzial6: {},
    },
  },
};

// Recorded fixture from https://api-krs.ms.gov.pl/api/krs/OdpisAktualny/0000635012?rejestr=P&format=json
const ALLEGRO_FIXTURE: PlKrsResponse = {
  odpis: {
    naglowekA: {
      numerKRS: "0000635012",
      dataRejestracjiWKRS: "02.09.2016",
      stanPozycji: 1,
    },
    dane: {
      dzial1: {
        danePodmiotu: {
          formaPrawna: "SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ",
          nazwa: "ALLEGRO SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ",
        },
        siedzibaIAdres: {
          siedziba: { miejscowosc: "POZNAŃ" },
          adres: {
            ulica: "UL. WIERZBIĘCICE",
            nrDomu: "1B",
            miejscowosc: "POZNAŃ",
            kodPocztowy: "61-569",
          },
        },
      },
      dzial3: {
        przedmiotDzialalnosci: {
          przedmiotPrzewazajacejDzialalnosci: [
            {
              opis: "DZIAŁALNOŚĆ PORTALI INTERNETOWYCH",
              kodDzial: "63",
              kodKlasa: "12",
              kodPodklasa: "Z",
            },
          ],
        },
      },
    },
  },
};

describe("Poland KRS open API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps COUNTRY_SOURCE 616 to pl and normalizes KRS numbers", () => {
    expect(COUNTRY_SOURCE[616]).toBe("pl");
    expect(normalizeKrs("6865")).toBe("0000006865");
    expect(normalizeKrs("KRS 0000 006 865")).toBe("0000006865");
    expect(normalizeKrs("0000-635-012")).toBe("0000635012");
    expect(normalizeKrs("0000000000")).toBeNull();
    expect(normalizeKrs("CD Projekt")).toBeNull();
    expect(normalizeKrs("12345678901")).toBeNull();
  });

  it("normalizes live KRS OdpisAktualny fixtures and maps PKD codes to NACE sectors", () => {
    const cd = plRecord(CD_PROJEKT_FIXTURE);
    expect(cd).toMatchObject({
      key: "pl:0000006865",
      source: "pl",
      registry: "Krajowy Rejestr Sądowy (Poland)",
      id: "0000006865",
      idLabel: "KRS",
      name: "Cd Projekt Red Spółka Akcyjna",
      country: 616,
      city: "Warszawa",
      address: "Jagiellońska 74, 03-301 Warszawa",
      sector: "Software and IT",
      activity: "62.10.A",
      founded: "2001-04-06",
      website: "https://www.cdprojekt.com",
      active: true,
      url: "https://wyszukiwarka-krs.ms.gov.pl/dane-szczegolowe-podmiotu;numerKRS=0000006865;typ=P",
    });

    const allegro = plRecord(ALLEGRO_FIXTURE);
    expect(allegro).toMatchObject({
      key: "pl:0000635012",
      city: "Poznań",
      address: "Wierzbięcice 1B, 61-569 Poznań",
      sector: "Software and IT",
      activity: "63.12.Z",
      founded: "2016-09-02",
      active: true,
    });

    // Exact 4-digit PKD 2007 -> NACE class mapping (62.01.Z -> Software)
    expect(pkdToNace({ kodDzial: "62", kodKlasa: "01", kodPodklasa: "Z" })).toBe("6201");
    const softwareRec = plRecord({
      ...ALLEGRO_FIXTURE,
      odpis: {
        ...ALLEGRO_FIXTURE.odpis,
        dane: {
          ...ALLEGRO_FIXTURE.odpis?.dane,
          dzial3: {
            przedmiotDzialalnosci: {
              przedmiotPrzewazajacejDzialalnosci: [{ kodDzial: "62", kodKlasa: "01", kodPodklasa: "Z" }],
            },
          },
          dzial6: { likwidacja: [{ dataOtwarciaLikwidacji: "01.01.2026" }] },
        },
      },
    });
    expect(softwareRec?.sector).toBe("Software");
    expect(softwareRec?.active).toBe(false);
  });

  it("supports searchRegistries (country=616), lookupById('pl', krs), 404, and skips KRS HTTP for name queries", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("api-krs.ms.gov.pl/api/krs/OdpisAktualny/0000006865")) {
        return Response.json(CD_PROJEKT_FIXTURE);
      }
      if (url.includes("api-krs.ms.gov.pl/api/krs/OdpisAktualny/0000000001")) {
        return new Response("", { status: 404 });
      }
      if (url.includes("api.gleif.org")) {
        return Response.json({ data: [] });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    // Search by short KRS number (padded automatically)
    const hit = await searchRegistries("6865", 616);
    expect(hit.failed).toEqual([]);
    expect(hit.results).toHaveLength(1);
    expect(hit.results[0]?.key).toBe("pl:0000006865");

    // 404 from KRS API returns empty results without marking source as failed
    const miss = await searchRegistries("0000000001", 616);
    expect(miss.failed).toEqual([]);
    expect(miss.results).toEqual([]);

    // Non-numeric name query should not hit api-krs.ms.gov.pl
    fetchMock.mockClear();
    const byName = await searchRegistries("CD Projekt", 616);
    expect(byName.failed).toEqual([]);
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("api-krs.ms.gov.pl"))).toBe(false);

    // Direct lookupById('pl', ...) for KYB verification
    const lookedUp = await lookupById("pl", "6865");
    expect(lookedUp?.id).toBe("0000006865");
    expect(lookedUp?.country).toBe(616);
  });
});
