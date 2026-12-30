import { describe, expect, it } from "vitest";
import {
  UTF8_BOM,
  buildCsvDocument,
  buildProjectionCsv,
  buildSensitivityCsv,
  escapeCsvCell,
} from "./csv";

describe("csv helpers", () => {
  it("escapes semicolons, quotes, and newlines correctly", () => {
    expect(escapeCsvCell("plain")).toBe("plain");
    expect(escapeCsvCell("a;b")).toBe('"a;b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('a;"b"\nc')).toBe('"a;""b""\nc"');
    expect(escapeCsvCell(null)).toBe("");
  });

  it("prefixes CSV output with a UTF-8 BOM", () => {
    const csv = buildCsvDocument([
      ["Jahr", "Wert;Hinweis"],
      [2026, 'Test "Quote"'],
    ]);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv).toBe('\uFEFFJahr;"Wert;Hinweis"\n2026;"Test ""Quote"""');
  });

  it("includes input assumptions metadata rows when requested", () => {
    const rows = [
      {
        year: 1,
        foundationWealth: 100000,
        personAssetPosition: 50000,
        compareWealth: 140000,
      },
    ];
    const csv = buildProjectionCsv(rows, {
      includeAssumptions: true,
      assumptions: [
        ["ETF-Rendite (%)", "7.0"],
        ["Notiz;Test", 'Wert "A"'],
      ],
    });
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    const lines = csv.slice(1).split("\n");
    expect(lines[0]).toBe("Parameter;Wert");
    expect(lines[1]).toBe("ETF-Rendite (%);7.0");
    expect(lines[2]).toBe('"Notiz;Test";"Wert ""A"""');
    expect(lines[3]).toBe("");
    expect(lines[4]).toBe(
      "Jahr;Stiftung Nettovermögen;Privatperson Vermögensposition;Gesamtvermögen;Vergleichsvermögen",
    );
    expect(lines[5]).toBe("1;100000.00;50000.00;150000.00;140000.00");
  });

  it("builds sensitivity CSV with 1D scenarios and 2D matrix", () => {
    const csv = buildSensitivityCsv(
      [{ title: "ETF-Rendite −1 Prozentpunkt", outcomeDelta: 12000.5, impact: -3000 }],
      {
        loanRates: [0.03, 0.04],
        etfRates: [0.06, 0.07],
        cells: [
          [{ outcomeDelta: 10000 }, { outcomeDelta: 9000 }],
          [{ outcomeDelta: 15000 }, { outcomeDelta: 14000 }],
        ],
      },
      30,
    );
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv).toContain("Szenario;Vermögensvorteil (Jahr 30);Veränderung gegenüber Basis");
    expect(csv).toContain("ETF-Rendite −1 Prozentpunkt;12000.50;-3000.00");
    expect(csv).toContain("ETF-Rendite \\ Darlehenszins;3.00 %;4.00 %");
    expect(csv).toContain("6.00 %;10000.00;9000.00");
  });

  it("includes tax breakdown rows when taxBreakdown is provided", () => {
    const rows = [
      {
        year: 1,
        foundationWealth: 100000,
        personAssetPosition: 50000,
        compareWealth: 140000,
      },
    ];
    const csv = buildProjectionCsv(rows, {
      taxBreakdown: {
        items: [
          { key: "giftTax", label: "Schenkungsteuer" },
          { key: "kst", label: "Körperschaftsteuer + SolZ" },
        ],
        foundation: { giftTax: 5000, kst: 1200 },
        private: { giftTax: 0, kst: 0 },
        foundationTotal: 6200,
        privateTotal: 0,
      },
    });
    expect(csv).toContain("Steuerart;Stiftungspfad (EUR);Vergleichspfad (EUR);Differenz (EUR)");
    expect(csv).toContain("Schenkungsteuer;5000.00;0.00;5000.00");
    expect(csv).toContain("Körperschaftsteuer + SolZ;1200.00;0.00;1200.00");
    expect(csv).toContain("Summe Steuern;6200.00;0.00;6200.00");
  });
});
