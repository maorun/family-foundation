import { GIFT_TAX_BRACKETS, KST_COMBINED_RATE, RELATIONSHIP_OPTIONS, SOLZ_ON_KST } from "./constants";

/**
 * Berechnet die Schenkung-/Erbschaftsteuer nach dem Stufentarif des § 19 Abs. 1 ErbStG
 * unter Anwendung der Härtefallregelung des § 19 Abs. 3 ErbStG.
 *
 * Die Härtefallregelung begrenzt den Steuermehrbetrag beim Überschreiten einer
 * Wertgrenze auf 50 % des Mehrbetrags des steuerpflichtigen Erwerbs über diese Grenze.
 *
 * @param {number} taxableAmount - Steuerpflichtiger Erwerb nach Abzug des Freibetrags (≥ 0)
 * @param {"I"|"II"|"III"} taxClass - Steuerklasse gem. § 15 ErbStG
 * @returns {number} Festzusetzende Steuer
 */
export function calculateGiftTaxByBrackets(taxableAmount, taxClass) {
  if (taxableAmount <= 0) return 0;
  const brackets = GIFT_TAX_BRACKETS[taxClass];
  let bracketIdx = brackets.findIndex((b) => taxableAmount <= b.upTo);
  // Defensive fallback: the last bracket always has upTo: Infinity, so this is
  // normally unreachable, but guards against accidental table truncation.
  if (bracketIdx === -1) bracketIdx = brackets.length - 1;

  const tax = taxableAmount * brackets[bracketIdx].rate;

  // § 19 Abs. 3 ErbStG: Härteklausel – der Steuermehrbetrag gegenüber der
  // nächstniedrigen Wertstufe darf 50 % des diese Stufe übersteigenden Betrages
  // nicht überschreiten.
  if (bracketIdx > 0) {
    const prev = brackets[bracketIdx - 1];
    const taxAtPrevCeiling = prev.upTo * prev.rate;
    const excess = taxableAmount - prev.upTo;
    if (tax - taxAtPrevCeiling > 0.5 * excess) {
      return taxAtPrevCeiling + 0.5 * excess;
    }
  }

  return tax;
}

export function getRelationshipOption(relationshipId) {
  return (
    RELATIONSHIP_OPTIONS.find((option) => option.id === relationshipId) ??
    RELATIONSHIP_OPTIONS[0]
  );
}

export function getPersonalTaxRateForYear(personalTaxSteps, year) {
  // personalTaxSteps is sorted ascending by fromYear; iterate in reverse for efficiency
  for (let i = personalTaxSteps.length - 1; i >= 0; i--) {
    if (personalTaxSteps[i].fromYear <= year) {
      return personalTaxSteps[i].rate;
    }
  }
  return personalTaxSteps[0].rate;
}

export function getLoanInterestRateForYear(baseRate, loanInterestSteps, year) {
  if (!loanInterestSteps || loanInterestSteps.length === 0) {
    return baseRate;
  }
  for (let i = loanInterestSteps.length - 1; i >= 0; i--) {
    if (loanInterestSteps[i].fromYear <= year) {
      return loanInterestSteps[i].rate;
    }
  }
  return baseRate;
}

export function computePropertyExitComparison({
  salePrice,
  foundationBookValue,
  privateBookValue,
  exitYear,
  personalTaxRate,
  kstRate = KST_COMBINED_RATE,
}) {
  const isPrivateTaxFree = exitYear > 10;
  const foundationGain = Math.max(0, salePrice - foundationBookValue);
  const foundationCapitalGainsTax = foundationGain * kstRate;
  const foundationNetProceeds = salePrice - foundationCapitalGainsTax;

  const privateGain = Math.max(0, salePrice - privateBookValue);
  const privateCapitalGainsTax = isPrivateTaxFree ? 0 : privateGain * personalTaxRate;
  const privateNetProceeds = salePrice - privateCapitalGainsTax;

  return {
    salePrice,
    exitYear,
    isPrivateTaxFree,
    foundationBookValue,
    privateBookValue,
    foundationGain,
    foundationCapitalGainsTax,
    foundationNetProceeds,
    privateGain,
    privateCapitalGainsTax,
    privateNetProceeds,
    netProceedsAdvantageFoundation: foundationNetProceeds - privateNetProceeds,
  };
}

/**
 * Berechnet den effektiven Abgeltungsteuersatz inklusive Solidaritätszuschlag
 * und optionaler Kirchensteuer (0 %, 8 % oder 9 %) gemäß § 32d Abs. 1 EStG.
 *
 * @param {number} [churchTaxRate=0] - Kirchensteuersatz als Dezimalzahl (0, 0.08 oder 0.09)
 * @returns {number} Effektiver Steuersatz als Dezimalzahl
 */
export function calculateAbgeltungsteuerWithChurchTax(churchTaxRate = 0) {
  const k = Math.max(0, churchTaxRate);
  const baseEStRate = 0.25 / (1 + 0.25 * k);
  return baseEStRate * (1 + SOLZ_ON_KST + k);
}

/**
 * Berechnet den effektiven Steuersatz für Destinatärszahlungen unter
 * Berücksichtigung der Günstigerprüfung (§ 32d Abs. 6 EStG).
 *
 * @param {{
 *   flatTaxRate: number,
 *   personalTaxRate?: number | null,
 *   useGuenstigerpruefung?: boolean,
 * }} params
 * @returns {number}
 */
export function calculateEffectiveDestinatarTaxRate({
  flatTaxRate,
  personalTaxRate = null,
  useGuenstigerpruefung = false,
}) {
  if (
    useGuenstigerpruefung &&
    personalTaxRate !== null &&
    personalTaxRate !== undefined &&
    Number.isFinite(personalTaxRate)
  ) {
    return Math.min(flatTaxRate, Math.max(0, personalTaxRate));
  }
  return flatTaxRate;
}

/**
 * Berechnet die Schenkungsteuer für mehrere Zuwendungen desselben Stifters
 * unter Zusammenrechnung innerhalb von 10 Jahren (§ 14 Abs. 1 ErbStG).
 *
 * @param {{
 *   gifts: Array<{ year: number, amount: number }>,
 *   allowance: number,
 *   taxClass: "I" | "II" | "III",
 * }} params
 */
export function calculateGiftTaxWith10YearAggregation({ gifts, allowance, taxClass }) {
  const sorted = [...(gifts ?? [])].sort((a, b) => a.year - b.year);
  const processed = [];

  for (const gift of sorted) {
    const priorInWindow = processed.filter((p) => gift.year - p.year <= 10);
    const totalIn10YrWindow =
      priorInWindow.reduce((sum, p) => sum + p.amount, 0) + Math.max(0, gift.amount);
    const taxOnSum = calculateGiftTaxByBrackets(
      Math.max(0, totalIn10YrWindow - Math.max(0, allowance)),
      taxClass,
    );
    const taxPaidOnPrior = priorInWindow.reduce((sum, p) => sum + p.taxPaid, 0);
    const taxPaid = Math.max(0, taxOnSum - taxPaidOnPrior);
    processed.push({
      year: gift.year,
      amount: Math.max(0, gift.amount),
      taxPaid,
      totalIn10YrWindow,
    });
  }

  return processed;
}

/**
 * Schlägt einen Zustiftungsplan vor, der alle 10 Jahre (§ 14 ErbStG)
 * den vollen Freibetrag steuerfrei ausschöpft.
 *
 * @param {{ projectionYears: number, allowance: number, donorCount?: number }} params
 */
export function suggest10YearEndowmentPlan({ projectionYears, allowance, donorCount = 1 }) {
  const years = [];
  for (let y = 11; y <= projectionYears; y += 11) {
    years.push(y);
  }
  return years.map((year) => ({
    year,
    amount: Math.max(0, allowance) * Math.max(1, donorCount),
  }));
}

/**
 * Berechnet KSt (+ SolZ) und Gewerbesteuer für Direktaktien in der Stiftung
 * gemäß § 8b KStG und § 9 Nr. 2a GewStG.
 *
 * @param {{
 *   dividendGross?: number,
 *   capitalGainGross?: number,
 *   holdingPercent?: number,
 *   gewerbesteuerRate?: number,
 *   kstCombinedRate?: number,
 * }} params
 */
export function calculateDirectShareTaxes({
  dividendGross = 0,
  capitalGainGross = 0,
  holdingPercent = 10,
  gewerbesteuerRate = 0,
  kstCombinedRate = KST_COMBINED_RATE,
}) {
  const safeDiv = Math.max(0, dividendGross);
  const safeGain = Math.max(0, capitalGainGross);
  const safeHolding = Math.max(0, holdingPercent);
  const safeGewSt = Math.max(0, gewerbesteuerRate);

  // Veräußerungsgewinne: 95 % steuerfrei (§ 8b Abs. 2, 3 KStG -> 5 % steuerpflichtig)
  const taxableGainKst = safeGain * 0.05;
  const gainKst = taxableGainKst * kstCombinedRate;
  const gainGewSt = taxableGainKst * safeGewSt;

  // Dividenden: >= 10 % Beteiligung -> 95 % steuerfrei; < 10 % -> 100 % steuerpflichtig (§ 8b Abs. 4 KStG)
  const taxableDividendKst = safeHolding >= 10 ? safeDiv * 0.05 : safeDiv;
  // Gewerbesteuer: < 15 % Beteiligung -> 100 % Hinzurechnung (§ 9 Nr. 2a GewStG)
  const taxableDividendGewSt = safeHolding >= 15 ? safeDiv * 0.05 : safeDiv;

  const dividendKst = taxableDividendKst * kstCombinedRate;
  const dividendGewSt = taxableDividendGewSt * safeGewSt;

  return {
    gainKst,
    gainGewSt,
    dividendKst,
    dividendGewSt,
    totalKst: gainKst + dividendKst,
    totalGewSt: gainGewSt + dividendGewSt,
    totalTax: gainKst + gainGewSt + dividendKst + dividendGewSt,
  };
}
