export const UTF8_BOM = "\uFEFF";

/**
 * Escapes a single CSV cell for semicolon-separated CSV output.
 * @param {string | number | boolean | null | undefined} value
 * @returns {string}
 */
export function escapeCsvCell(value) {
  if (value === null || value === undefined) {
    return "";
  }
  const text = String(value);
  if (/[;"\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

/**
 * Serializes a 2D array of cells into a semicolon-separated CSV string with UTF-8 BOM.
 * @param {Array<Array<string | number | boolean | null | undefined>>} rows
 * @returns {string}
 */
export function buildCsvDocument(rows) {
  const lines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(";"));
  return `${UTF8_BOM}${lines.join("\n")}`;
}

/**
 * Builds the yearly wealth projection CSV, optionally including active input assumptions.
 * @param {Array<{
 *   year: number,
 *   foundationWealth: number,
 *   personAssetPosition: number,
 *   compareWealth: number,
 * }>} rows
 * @param {{
 *   includeAssumptions?: boolean,
 *   assumptions?: Array<Array<string | number | boolean>>,
 *   taxBreakdown?: {
 *     items: Array<{ key: string, label: string }>,
 *     foundation: Record<string, number>,
 *     private: Record<string, number>,
 *     foundationTotal: number,
 *     privateTotal: number,
 *   } | null,
 * }} [options]
 * @returns {string}
 */
export function buildProjectionCsv(
  rows,
  { includeAssumptions = false, assumptions = [], taxBreakdown = null } = {},
) {
  /** @type {Array<Array<string | number | boolean | null | undefined>>} */
  const csvRows = [];

  if (includeAssumptions && assumptions.length > 0) {
    csvRows.push(["Parameter", "Wert"]);
    for (const [label, value] of assumptions) {
      csvRows.push([label, value]);
    }
    csvRows.push([]);
  }

  csvRows.push([
    "Jahr",
    "Stiftung Nettovermögen",
    "Privatperson Vermögensposition",
    "Gesamtvermögen",
    "Vergleichsvermögen",
  ]);

  for (const row of rows) {
    csvRows.push([
      row.year,
      row.foundationWealth.toFixed(2),
      row.personAssetPosition.toFixed(2),
      (row.foundationWealth + row.personAssetPosition).toFixed(2),
      row.compareWealth.toFixed(2),
    ]);
  }

  if (taxBreakdown && Array.isArray(taxBreakdown.items)) {
    csvRows.push([]);
    csvRows.push(["Steuerart", "Stiftungspfad (EUR)", "Vergleichspfad (EUR)", "Differenz (EUR)"]);
    for (const item of taxBreakdown.items) {
      const fVal = taxBreakdown.foundation[item.key] ?? 0;
      const pVal = taxBreakdown.private[item.key] ?? 0;
      csvRows.push([
        item.label,
        fVal.toFixed(2),
        pVal.toFixed(2),
        (fVal - pVal).toFixed(2),
      ]);
    }
    csvRows.push([
      "Summe Steuern",
      taxBreakdown.foundationTotal.toFixed(2),
      taxBreakdown.privateTotal.toFixed(2),
      (taxBreakdown.foundationTotal - taxBreakdown.privateTotal).toFixed(2),
    ]);
  }

  return buildCsvDocument(csvRows);
}

/**
 * Builds a CSV export for the 1D sensitivity scenarios and optional 2D sensitivity matrix.
 * @param {Array<{
 *   title: string,
 *   outcomeDelta: number,
 *   impact: number,
 * }>} sensitivityScenarios
 * @param {{
 *   loanRates: number[],
 *   etfRates: number[],
 *   cells: Array<Array<{ outcomeDelta: number }>>,
 * } | null | undefined} sensitivityMatrix
 * @param {number} projectionYears
 * @returns {string}
 */
export function buildSensitivityCsv(sensitivityScenarios, sensitivityMatrix, projectionYears) {
  /** @type {Array<Array<string | number | boolean | null | undefined>>} */
  const csvRows = [
    ["Szenario", `Vermögensvorteil (Jahr ${projectionYears})`, "Veränderung gegenüber Basis"],
  ];

  for (const scenario of sensitivityScenarios) {
    csvRows.push([
      scenario.title,
      scenario.outcomeDelta.toFixed(2),
      scenario.impact.toFixed(2),
    ]);
  }

  if (sensitivityMatrix && sensitivityMatrix.cells.length > 0) {
    csvRows.push([]);
    csvRows.push([
      "ETF-Rendite \\ Darlehenszins",
      ...sensitivityMatrix.loanRates.map((rate) => `${(rate * 100).toFixed(2)} %`),
    ]);
    for (let rIdx = 0; rIdx < sensitivityMatrix.cells.length; rIdx += 1) {
      const rowCells = sensitivityMatrix.cells[rIdx];
      csvRows.push([
        `${(sensitivityMatrix.etfRates[rIdx] * 100).toFixed(2)} %`,
        ...rowCells.map((cell) => cell.outcomeDelta.toFixed(2)),
      ]);
    }
  }

  return buildCsvDocument(csvRows);
}
