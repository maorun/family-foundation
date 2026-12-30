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

/**
 * Vervielfältiger-Stützstellen nach § 14 Abs. 1 BewG (BMF-Sterbetafel, gemittelt).
 * @type {Array<[number, number]>}
 */
export const BEWG_14_MULTIPLIER_ANCHORS = [
  [0, 18.5],
  [20, 18.2],
  [30, 17.8],
  [40, 16.7],
  [50, 15.1],
  [55, 14.0],
  [60, 12.7],
  [65, 11.4],
  [70, 9.9],
  [75, 8.3],
  [80, 6.7],
  [85, 5.2],
  [90, 3.9],
  [95, 2.9],
  [100, 2.0],
];

/**
 * Interpoliert den Kapitalwert-Vervielfältiger nach § 14 BewG für ein Lebensalter.
 *
 * @param {number} age Lebensalter des Schenkers in Jahren
 * @returns {number}
 */
export function getBewg14Multiplier(age) {
  const safeAge = Math.max(0, Math.min(100, Number(age) || 0));
  for (let i = 0; i < BEWG_14_MULTIPLIER_ANCHORS.length - 1; i += 1) {
    const [a1, m1] = BEWG_14_MULTIPLIER_ANCHORS[i];
    const [a2, m2] = BEWG_14_MULTIPLIER_ANCHORS[i + 1];
    if (safeAge >= a1 && safeAge <= a2) {
      const ratio = a2 === a1 ? 0 : (safeAge - a1) / (a2 - a1);
      return m1 + ratio * (m2 - m1);
    }
  }
  return BEWG_14_MULTIPLIER_ANCHORS[BEWG_14_MULTIPLIER_ANCHORS.length - 1][1];
}

/**
 * Berechnet den Kapitalwert eines Vorbehaltsnießbrauchs nach § 14 BewG (inkl. § 16 BewG Begrenzung).
 *
 * @param {{ donorAge: number, annualYield: number, giftValue: number }} params
 */
export function calculateUsufructValue({ donorAge, annualYield, giftValue }) {
  const safeGift = Math.max(0, Number(giftValue) || 0);
  const safeYield = Math.max(0, Number(annualYield) || 0);
  const multiplier = getBewg14Multiplier(donorAge);
  // § 16 BewG: Jahreswert begrenzt auf Steuerwert / 18,6
  const maxAnnualYield = safeGift / 18.6;
  const cappedAnnualYield = Math.min(safeYield, maxAnnualYield);
  const capitalizedValue = Math.min(safeGift, cappedAnnualYield * multiplier);
  const netGiftValue = Math.max(0, safeGift - capitalizedValue);
  const expectedDurationYears = Math.max(1, Math.round(multiplier));

  return {
    donorAge: Math.max(0, Math.min(100, Number(donorAge) || 0)),
    multiplier,
    annualYield: safeYield,
    cappedAnnualYield,
    capitalizedValue,
    netGiftValue,
    expectedDurationYears,
  };
}

/**
 * Berechnet die Verschonung für Betriebsvermögen nach §§ 13a, 13b ErbStG (85 % oder 100 %) inkl. Nachversteuerung.
 *
 * @param {object} params
 * @param {number} params.businessAssetValue Wert des übertragenen Betriebsvermögens (€)
 * @param {string} [params.reliefOption] "85" (Regelverschonung) oder "100" (Optionsverschonung)
 * @param {number} [params.giftTaxAllowance] Persönlicher Freibetrag (€)
 * @param {string} [params.giftTaxClass] Steuerklasse ("I" | "II" | "III")
 * @param {boolean} [params.payrollFulfilled] Lohnsummenfrist eingehalten
 * @param {boolean} [params.holdingPeriodFulfilled] Behaltensfrist (5 bzw. 7 Jahre) eingehalten
 */
export function calculateBusinessAssetRelief({
  businessAssetValue,
  reliefOption = "85",
  giftTaxAllowance = 0,
  giftTaxClass = "I",
  payrollFulfilled = true,
  holdingPeriodFulfilled = true,
}) {
  const safeValue = Math.max(0, Number(businessAssetValue) || 0);
  const safeAllowance = Math.max(0, Number(giftTaxAllowance) || 0);
  const isFullRelief = reliefOption === "100";
  const reliefRate = isFullRelief ? 1.0 : 0.85;
  const requiredHoldingYears = isFullRelief ? 7 : 5;

  const exemptValue = safeValue * reliefRate;
  const remainderBeforeAllowance = Math.max(0, safeValue - exemptValue);

  // Abzugsbetrag nach § 13a Abs. 2 ErbStG (150.000 € bei Regelverschonung, Abschmelzung um 50 % des Überschusses)
  const abzugsbetrag = isFullRelief
    ? 0
    : Math.max(0, 150_000 - Math.max(0, remainderBeforeAllowance - 150_000) * 0.5);

  const safeTaxClass = giftTaxClass === "II" || giftTaxClass === "III" ? giftTaxClass : "I";
  const valueAfterRelief = Math.max(0, remainderBeforeAllowance - abzugsbetrag);
  const taxableWithRelief = Math.max(0, valueAfterRelief - safeAllowance);
  const initialGiftTax = calculateGiftTaxByBrackets(taxableWithRelief, safeTaxClass);

  const taxableWithoutRelief = Math.max(0, safeValue - safeAllowance);
  const fullGiftTaxWithoutRelief = calculateGiftTaxByBrackets(taxableWithoutRelief, safeTaxClass);

  const conditionsFulfilled = Boolean(payrollFulfilled) && Boolean(holdingPeriodFulfilled);
  const clawbackTax = conditionsFulfilled
    ? 0
    : Math.max(0, fullGiftTaxWithoutRelief - initialGiftTax);

  return {
    businessAssetValue: safeValue,
    reliefOption: isFullRelief ? "100" : "85",
    reliefRate,
    requiredHoldingYears,
    exemptValue,
    abzugsbetrag,
    valueAfterRelief,
    initialGiftTax,
    fullGiftTaxWithoutRelief,
    taxSavingWithRelief: Math.max(0, fullGiftTaxWithoutRelief - initialGiftTax),
    conditionsFulfilled,
    clawbackTax,
    effectiveGiftTax: initialGiftTax + clawbackTax,
  };
}


