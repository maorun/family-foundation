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
