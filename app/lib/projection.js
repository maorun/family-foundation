import {
  BUNDESLAENDER,
  DEFAULT_FORM_VALUES,
  DEFAULT_PERSONAL_TAX_STEPS,
  DEFAULT_RELATIONSHIP_ID,
  DEGRESSIVE_AFA_RATE,
  ERBERSATZ_CHILDREN,
  ERBERSATZ_CHILD_ALLOWANCE,
  ERBERSATZ_CYCLE_YEARS,
  ERBERSATZ_INSTALLMENT_INTEREST_RATE,
  ERBERSATZ_TAX_CLASS,
  ETF_VORABPAUSCHALE_BASIS_FACTOR,
  KST_COMBINED_RATE,
  SOLZ_ON_KST,
  SONDER_AFA_7B_BASE_LIMIT_PER_SQM,
  SONDER_AFA_7B_COST_LIMIT_PER_SQM,
  SONDER_AFA_7B_RATE,
  SONDER_AFA_7B_YEARS,
  getEffectiveFormValues,
} from "./constants";
import {
  applyEtfYear,
  computeEtfSaleTaxData,
  computePartialEtfSale,
  computePartialEtfSaleWithLoss,
} from "./etf";
import {
  calculateDirectShareTaxes,
  calculateEffectiveDestinatarTaxRate,
  calculateGiftTaxByBrackets,
  calculateGiftTaxWith10YearAggregation,
  calculateUsufructValue,
  computePropertyExitComparison,
  getLoanInterestRateForYear,
  getPersonalTaxRateForYear,
  getRelationshipOption,
} from "./tax";
import {
  createProjectionInput,
  validateFormValues,
  validatePersonalTaxSteps,
} from "./validation";

export * from "./constants";
export * from "./chart";
export * from "./tax";
export * from "./validation";
export * from "./etf";

export function calculateYearlyDepreciation({
  method = "linear",
  remainingValue,
  initialBase,
  linearRate,
  ownershipYear,
  switchedToLinear = false,
  fixedLinearAmount = 0,
}) {
  if (remainingValue <= 0 || linearRate <= 0) {
    return { amount: 0, switchedToLinear, fixedLinearAmount };
  }
  if (method !== "degressive") {
    return {
      amount: Math.min(remainingValue, initialBase * linearRate),
      switchedToLinear: false,
      fixedLinearAmount: 0,
    };
  }
  if (switchedToLinear) {
    return {
      amount: Math.min(remainingValue, fixedLinearAmount),
      switchedToLinear: true,
      fixedLinearAmount,
    };
  }
  const degressiveAmount = remainingValue * DEGRESSIVE_AFA_RATE;
  const totalUsefulYears = 1 / linearRate;
  const remainingUsefulYears = Math.max(1, totalUsefulYears - (ownershipYear - 1));
  const linearOnRemaining = remainingValue / remainingUsefulYears;
  if (linearOnRemaining > degressiveAmount) {
    return {
      amount: Math.min(remainingValue, linearOnRemaining),
      switchedToLinear: true,
      fixedLinearAmount: linearOnRemaining,
    };
  }
  return {
    amount: Math.min(remainingValue, degressiveAmount),
    switchedToLinear: false,
    fixedLinearAmount: 0,
  };
}

/**
 * Computes § 7b EStG Sonder-AfA (5 % p.a. for 4 years) for new rental housing
 * if construction cost per sqm does not exceed 5,200 €/m², capped at 4,000 €/m² base.
 */
export function calculateSonderAfa7b({
  enabled = false,
  livingAreaSqm = 0,
  buildingValue = 0,
  ownershipYear = 0,
  remainingValue = 0,
}) {
  if (
    !enabled ||
    ownershipYear < 1 ||
    ownershipYear > SONDER_AFA_7B_YEARS ||
    remainingValue <= 0 ||
    livingAreaSqm <= 0 ||
    buildingValue <= 0
  ) {
    return 0;
  }
  const costPerSqm = buildingValue / livingAreaSqm;
  if (costPerSqm > SONDER_AFA_7B_COST_LIMIT_PER_SQM) {
    return 0;
  }
  const assessmentBase = Math.min(buildingValue, livingAreaSqm * SONDER_AFA_7B_BASE_LIMIT_PER_SQM);
  return Math.min(remainingValue, assessmentBase * SONDER_AFA_7B_RATE);
}

/**
 * Splits a gross distribution across beneficiaries by filling each beneficiary's
 * unused saver allowance first, then splitting the remainder by ratio.
 *
 * @param {{
 *   totalGross: number,
 *   beneficiaries: Array<{ name?: string, allowance: number, ratio: number, personalTaxRate?: number | null }>,
 *   taxRate: number,
 *   useGuenstigerpruefung?: boolean,
 * }} params
 */
export function calculateOptimalDistributionSplit({
  totalGross,
  beneficiaries,
  taxRate,
  useGuenstigerpruefung = false,
}) {
  const safeTotal = Math.max(0, totalGross);
  if (!Array.isArray(beneficiaries) || beneficiaries.length === 0 || safeTotal <= 0) {
    return {
      allocations: [],
      totalTax: 0,
      equalSplitTax: 0,
      taxSaving: 0,
    };
  }

  let remaining = safeTotal;
  const baseAllocations = beneficiaries.map((b) => {
    const fill = Math.min(remaining, Math.max(0, b.allowance ?? 0));
    remaining -= fill;
    return fill;
  });

  const totalRatio = beneficiaries.reduce((sum, b) => sum + Math.max(0, b.ratio ?? 0), 0);
  const allocations = beneficiaries.map((b, idx) => {
    const share =
      totalRatio > 0 ? Math.max(0, b.ratio ?? 0) / totalRatio : 1 / beneficiaries.length;
    const gross = baseAllocations[idx] + remaining * share;
    const allowance = Math.max(0, b.allowance ?? 0);
    const taxable = Math.max(0, gross - allowance);
    const effectiveRate = calculateEffectiveDestinatarTaxRate({
      flatTaxRate: taxRate,
      personalTaxRate: b.personalTaxRate ?? null,
      useGuenstigerpruefung,
    });
    const tax = taxable * effectiveRate;
    return {
      name: b.name || `Destinatär ${idx + 1}`,
      allowance,
      ratio: Math.max(0, b.ratio ?? 0),
      effectiveRate,
      gross,
      taxable,
      tax,
      net: gross - tax,
    };
  });

  const equalGross = safeTotal / beneficiaries.length;
  const equalSplitTax = beneficiaries.reduce((sum, b) => {
    const taxable = Math.max(0, equalGross - Math.max(0, b.allowance ?? 0));
    const effectiveRate = calculateEffectiveDestinatarTaxRate({
      flatTaxRate: taxRate,
      personalTaxRate: b.personalTaxRate ?? null,
      useGuenstigerpruefung,
    });
    return sum + taxable * effectiveRate;
  }, 0);

  const totalTax = allocations.reduce((sum, a) => sum + a.tax, 0);
  return {
    allocations,
    totalTax,
    equalSplitTax,
    taxSaving: Math.max(0, equalSplitTax - totalTax),
  };
}

/**
 * Berechnet die Jahresmiete je nach Mietmodell (Wachstumsrate, Indexmiete oder Staffelmiete).
 *
 * @param {object} params
 * @param {number} params.baseMonthlyRent Anfangsmiete pro Monat in Euro
 * @param {number} params.year Projektionsjahr (>= 1)
 * @param {string} [params.rentModel] "growth" | "index" | "stepped"
 * @param {number} [params.rentGrowthRate] Jährliche Steigerungsrate (Standard: inflationRate)
 * @param {number} [params.inflationRate] Inflationsrate (für Indexmiete)
 * @param {Array<{year: number, monthlyRent: number}>} [params.rentSteps] Staffelmieten
 * @param {number} [params.vacancyRate] Leerstandsquote (Dezimalwert, z. B. 0.05 für 5 %)
 */
export function calculateYearlyRent({
  baseMonthlyRent,
  year,
  rentModel = "growth",
  rentGrowthRate,
  inflationRate = 0,
  rentSteps = [],
  vacancyRate = 0,
}) {
  const safeBase = Math.max(0, Number(baseMonthlyRent) || 0);
  const safeYear = Math.max(1, Math.round(Number(year) || 1));
  const clampedVacancy = Math.min(1, Math.max(0, Number(vacancyRate) || 0));
  const occupancyFactor = 1 - clampedVacancy;

  if (rentModel === "stepped" && Array.isArray(rentSteps) && rentSteps.length > 0) {
    const applicable = rentSteps
      .filter((s) => Number(s?.year) >= 1 && Number(s?.year) <= safeYear)
      .sort((a, b) => Number(a.year) - Number(b.year));
    if (applicable.length > 0) {
      return Math.max(0, Number(applicable[applicable.length - 1].monthlyRent) || 0) * 12 * occupancyFactor;
    }
    return safeBase * 12 * occupancyFactor;
  }

  if (rentModel === "index") {
    return (
      safeBase *
      12 *
      Math.pow(1 + Math.max(0, Number(inflationRate) || 0), safeYear - 1) *
      occupancyFactor
    );
  }

  const rate =
    typeof rentGrowthRate === "number" && Number.isFinite(rentGrowthRate)
      ? Math.max(0, rentGrowthRate)
      : Math.max(0, Number(inflationRate) || 0);
  return safeBase * 12 * Math.pow(1 + rate, safeYear - 1) * occupancyFactor;
}

export function calculateProjection(input) {
  const propertyValue = input.buildingValue + input.landValue;
  const annualRent = input.monthlyRent * 12;
  const costDetails = input.costDetails?.enabled ? input.costDetails : null;
  const foundationSetupCost = costDetails
    ? Math.max(0, (costDetails.notary || 0) + (costDetails.supervisoryAuthority || 0))
    : Math.max(0, input.foundationSetupCost ?? 0);
  const baseAnnualAdminCost = costDetails
    ? Math.max(
        0,
        (costDetails.taxAdviser || 0) +
          (costDetails.annualAccounts || 0) +
          (costDetails.bankFees || 0),
      )
    : Math.max(0, input.annualAdminCost ?? 0);
  const costInflationRate =
    costDetails && typeof costDetails.costInflationRate === "number"
      ? Math.max(0, costDetails.costInflationRate)
      : input.inflationRate;

  const founderPaysSetupCost = input.founderPaysSetupCost ?? false;
  // When the founder/lender pays the setup costs out of their own pocket, the
  // foundation does not bear them – only the person's initial cash is reduced.
  const foundationEffectiveSetupCost = founderPaysSetupCost ? 0 : foundationSetupCost;

  const usufructInfo = input.usufruct?.enabled
    ? calculateUsufructValue({
        donorAge: input.usufruct.donorAge ?? 60,
        annualYield: input.usufruct.annualYield ?? 0,
        giftValue: input.initialCapital,
      })
    : null;
  const effectiveGiftCapital = usufructInfo ? usufructInfo.netGiftValue : input.initialCapital;

  const donorCount = Math.max(1, Math.round(input.donorCount ?? 1));
  const perDonorAllowance = Math.max(0, input.giftTaxAllowance ?? 0);
  const perDonorCapital = effectiveGiftCapital / donorCount;
  const perDonorTaxableBase = Math.max(0, perDonorCapital - perDonorAllowance);
  const giftTaxAllowance = perDonorAllowance * donorCount;
  const taxableGiftBase = perDonorTaxableBase * donorCount;
  const giftTax =
    calculateGiftTaxByBrackets(perDonorTaxableBase, input.giftTaxClass) * donorCount;
  const additionalEndowments = input.additionalEndowments ?? [];
  const donor1Gifts = [
    { year: 0, amount: perDonorCapital, _isInitial: true },
    ...additionalEndowments
      .filter((e) => e.donor !== 2)
      .map((e) => ({ year: e.year, amount: e.amount, _isInitial: false })),
  ];
  const donor2Gifts = [
    { year: 0, amount: donorCount === 2 ? perDonorCapital : 0, _isInitial: true },
    ...additionalEndowments
      .filter((e) => e.donor === 2)
      .map((e) => ({ year: e.year, amount: e.amount, _isInitial: false })),
  ];
  const donor1Aggregated = calculateGiftTaxWith10YearAggregation({
    gifts: donor1Gifts,
    allowance: perDonorAllowance,
    taxClass: input.giftTaxClass,
  });
  const donor2Aggregated = calculateGiftTaxWith10YearAggregation({
    gifts: donor2Gifts,
    allowance: perDonorAllowance,
    taxClass: input.giftTaxClass,
  });
  // Map year -> list of { amount, taxPaid } for year >= 1 (skipping the initial year-0 entry at index 0)
  const additionalEndowmentsByYear = new Map();
  for (const list of [donor1Aggregated.slice(1), donor2Aggregated.slice(1)]) {
    for (const item of list) {
      const arr = additionalEndowmentsByYear.get(item.year) ?? [];
      arr.push({ amount: item.amount, taxPaid: item.taxPaid });
      additionalEndowmentsByYear.set(item.year, arr);
    }
  }
  const realEstateTax = propertyValue * input.realEstateTaxRate;
  const inventoryValue = Math.max(0, input.inventoryValue ?? 0);
  const inventoryUsefulLifeYears = Math.max(1, Math.round(input.inventoryUsefulLifeYears ?? 10));
  const annualRunningPropertyCost = Math.max(0, input.annualRunningPropertyCost ?? 0);
  const effectiveLinearDepreciationRate =
    (input.remainingUsefulLifeYears ?? 0) > 0
      ? 1 / input.remainingUsefulLifeYears
      : input.depreciationRate;
  const acquisitionMaintenanceLimit = 0.15 * input.buildingValue;
  const acquisitionMaintenanceFirst3YearsTotal = (input.maintenanceEvents ?? [])
    .filter((e) => e.year >= 1 && e.year <= 3)
    .reduce((sum, e) => sum + e.amount, 0);
  const acquisitionMaintenanceExceeded =
    input.buildingValue > 0 && acquisitionMaintenanceFirst3YearsTotal > acquisitionMaintenanceLimit;
  const acquisitionMaintenanceExcessAmount = acquisitionMaintenanceExceeded
    ? acquisitionMaintenanceFirst3YearsTotal - acquisitionMaintenanceLimit
    : 0;

  // Grunderwerbsteuer aufgeteilt auf Gebäude und Grundstück (proportional zum Kaufpreis)
  const buildingRatio = propertyValue > 0 ? input.buildingValue / propertyValue : 0;
  const realEstateTaxBuildingPortion = realEstateTax * buildingRatio;
  const realEstateTaxLandPortion = realEstateTax - realEstateTaxBuildingPortion;

  // Die anteilige GrESt am Gebäude erhöht die abschreibungsfähige Anschaffungskostenbasis
  const depreciableBuildingBase = input.buildingValue + realEstateTaxBuildingPortion;
  // Buchwert des Grundstücks inkl. GrESt-Anteil (nicht abschreibungsfähig)
  const landBookBase = input.landValue + realEstateTaxLandPortion;
  const privateRealEstateTax = input.comparePaysRealEstateTax ? realEstateTax : 0;
  const privateDepreciableBuildingBase =
    input.buildingValue +
    (input.comparePaysRealEstateTax ? realEstateTaxBuildingPortion : 0);

  const initialCash =
    input.initialCapital -
    giftTax -
    foundationEffectiveSetupCost +
    input.loanAmount -
    propertyValue -
    inventoryValue -
    realEstateTax;

  // Deferred purchase: if there is not enough money even with the loan, invest in ETF first
  // and buy the property once the ETF has grown enough to cover property + transfer tax
  const deferredPurchase = initialCash < 0;

  let foundationOwnsProperty = !deferredPurchase;
  let purchaseYear = deferredPurchase ? null : 0;

  // In deferred mode: start with equity only (no loan taken, no property bought yet)
  let foundationCash = deferredPurchase ? input.initialCapital - giftTax - foundationEffectiveSetupCost : initialCash;
  const directShareConfig = input.directSharePortfolio;
  const directShareEnabled = Boolean(
    directShareConfig?.enabled && (directShareConfig?.initialAmount ?? 0) > 0,
  );
  let foundationDirectShareBalance = directShareEnabled
    ? Math.min(Math.max(0, directShareConfig.initialAmount), Math.max(0, foundationCash))
    : 0;
  let foundationDirectShareBasis = foundationDirectShareBalance;
  foundationCash -= foundationDirectShareBalance;
  let foundationEtfBalance = 0;
  let foundationEtfContributions = 0;
  let foundationEtfTaxedGains = 0;
  let remainingLoan = deferredPurchase ? 0 : input.loanAmount;
  let remainingDepreciableBuildingValue = deferredPurchase ? 0 : depreciableBuildingBase;
  let remainingInventoryValue = deferredPurchase ? 0 : inventoryValue;
  // Tracks the total depreciable base including AfA-qualifying maintenance additions
  let effectiveDepreciableBase = deferredPurchase ? 0 : depreciableBuildingBase;
  let foundationAfaSwitched = false;
  let foundationAfaFixedLinear = 0;
  // When the founder pays setup costs, their initial cash is reduced by that amount.
  // A negative starting balance represents money the founder spent at founding time and
  // is gradually recovered through interest payments received from the foundation.
  let personCash = founderPaysSetupCost ? -foundationSetupCost : 0;
  let personEtfBalance = 0;
  let personEtfContributions = 0;
  let personEtfTaxedGains = 0;
  let personEtfLossCarryforward = 0;

  // Erbersatzsteuer-Tracking (§ 1 Abs. 1 Nr. 4 ErbStG)
  let erbsRemainingLiability = 0;
  let erbsCurrentInstallment = 0;
  let erbsCurrentCycleAmount = 0;

  // Körperschaftsteuer-Verlustvortrag (§ 10d EStG i.V.m. § 8 KStG)
  let taxLossCarryforward = 0;

  // Kumulierte Zinsen/Steuer der darlehensgebenden Person (für endfälliges Darlehen)
  let personCumulativeGrossInterest = 0;
  let personCumulativeInterestTax = 0;

  // Vergleichsszenario: Privatvermietung ohne Stiftung
  // Kein Schenkungssteuerabzug, Mieteinnahmen zum persönlichen Steuersatz besteuert,
  // kein Darlehen, keine Verwaltungskosten
  let privateCash =
    input.initialCapital + input.loanAmount - propertyValue - inventoryValue - privateRealEstateTax;
  let compareEtfBalance = 0;
  let compareEtfContributions = 0;
  let compareEtfTaxedGains = 0;
  let compareEtfLossCarryforward = 0;
  let privateRemainingDepreciableBuilding = privateDepreciableBuildingBase;
  let privateRemainingInventoryValue = inventoryValue;
  // Tracks the total depreciable base for the private comparison including AfA-qualifying maintenance
  let privateEffectiveDepreciableBase = privateDepreciableBuildingBase;
  let privateAfaSwitched = false;
  let privateAfaFixedLinear = 0;

  // Vergleichsszenario: Gleiches Vermögen komplett in ETF (keine Immobilie)
  // Startet mit demselben Stiftungskapital, kein Darlehen, keine Immobilie, nur ETF
  let etfOnlyCash = input.initialCapital;
  let etfOnlyEtfBalance = 0;
  let etfOnlyEtfContributions = 0;
  let etfOnlyEtfTaxedGains = 0;
  let etfOnlyEtfLossCarryforward = 0;

  // Vergleichsszenario: Selbstnutzung – Person kauft Immobilie selbst und nutzt sie
  // Kein Darlehen an Stiftung, keine AfA (da Eigennutzung), keine Mieteinnahmen.
  // Optional: KfW-Förderkredit zu sehr günstigen Konditionen; der nicht in die Immobilie
  // geflossene Betrag wird in ETFs investiert, jährliche Tilgung und Zinsen werden abgezogen.
  // Fallback-Werte für den Fall, dass input-Felder fehlen: Betrag 0 → kein Kredit, Zins 0 → keine Zinslast.
  const selfUseKfwLoanAmount = input.selfUseKfwLoanAmount ?? 0;
  const selfUseKfwLoanInterestRate = input.selfUseKfwLoanInterestRate ?? 0;
  const selfUseKfwLoanTermYears = input.selfUseKfwLoanTermYears ?? 10;
  let selfUseCash =
    input.initialCapital + input.loanAmount - propertyValue - privateRealEstateTax + selfUseKfwLoanAmount;
  let selfUseEtfBalance = 0;
  let selfUseEtfContributions = 0;
  let selfUseEtfTaxedGains = 0;
  let selfUseEtfLossCarryforward = 0;
  let selfUseRemainingKfwLoan = selfUseKfwLoanAmount;

  const buildingBookValue0 = deferredPurchase ? 0 : depreciableBuildingBase + landBookBase;

  const rows = [
    {
      year: 0,
      foundationCash,
      foundationEtfBalance,
      foundationEtfLiquidationValue: 0,
      foundationVorabTax: 0,
      foundationVorabTaxCredit: 0,
      foundationEtfVorabBase: 0,
      foundationEtfSaleTax: 0,
      foundationEtfDeficitSaleGross: 0,
      foundationEtfDeficitSaleTax: 0,
      foundationEtfDeficitSaleNet: 0,
      taxableResult: -giftTax - foundationEffectiveSetupCost,
      foundationWealth: deferredPurchase
        ? foundationCash + foundationDirectShareBalance
        : foundationCash + foundationDirectShareBalance + propertyValue - remainingLoan,
      remainingLoan,
      personNetCashFlow: 0,
      personAssetPosition: deferredPurchase ? personCash : remainingLoan + personCash,
      personCash,
      personEtfBalance,
      personEtfLiquidationValue: 0,
      personVorabTax: 0,
      personEtfSaleTax: 0,
      personalTaxRate: getPersonalTaxRateForYear(input.personalTaxSteps, 1),
      // Bilanz Jahr 0
      buildingBookValue: buildingBookValue0,
      totalAssets: deferredPurchase
        ? foundationCash + foundationDirectShareBalance
        : foundationCash + foundationDirectShareBalance + buildingBookValue0,
      equity: deferredPurchase
        ? foundationCash + foundationDirectShareBalance
        : foundationCash + foundationDirectShareBalance + buildingBookValue0 - remainingLoan,
      // Erbersatzsteuer
      erbsTriggeredAmount: 0,
      erbsInstallmentShare: 0,
      erbsCurrentCycleAmount: 0,
      erbsInstallmentPaid: 0,
      erbsRemainingLiability: 0,
      // Vergleichsvermögen Privatvermietung Jahr 0
      compareWealth: privateCash + propertyValue,
      compareEtfBalance,
      compareEtfLiquidationValue: 0,
      compareVorabTax: 0,
      compareEtfSaleTax: 0,
      // Vergleichsvermögen ETF-only (ohne Immobilie) Jahr 0
      etfOnlyWealth: etfOnlyCash,
      etfOnlyEtfBalance,
      etfOnlyEtfLiquidationValue: 0,
      etfOnlyVorabTax: 0,
      etfOnlyEtfSaleTax: 0,
      // Vergleichsvermögen Selbstnutzung Jahr 0
      selfUseWealth: selfUseCash + propertyValue - selfUseRemainingKfwLoan,
      selfUseEtfBalance,
      selfUseEtfLiquidationValue: 0,
      selfUseVorabTax: 0,
      selfUseEtfSaleTax: 0,
      selfUseMaintCashOut: 0,
      selfUseMaintEtfSaleGross: 0,
      selfUseMaintEtfSaleTax: 0,
      selfUseMaintEtfSaleNet: 0,
      selfUseRemainingKfwLoan,
      selfUseKfwInterest: 0,
      selfUseKfwRepayment: 0,
      propertyOwned: !deferredPurchase,
      propertyBoughtThisYear: false,
      etfSaleForPurchase: 0,
      etfSaleTaxForPurchase: 0,
      etfSaleNetForPurchase: 0,
      personCumulativeGrossInterest: 0,
      personCumulativeInterestTax: 0,
      guvKstAmount: 0,
      guvGewStAmount: 0,
      guvKstBase: 0,
      guvKstUsedCarryforward: 0,
      guvLossCarryforward: 0,
      guvMaintenanceEtfSaleGross: 0,
      guvMaintenanceEtfSaleTax: 0,
      guvMaintenanceEtfSaleNet: 0,
      compareMaintenanceCashOut: 0,
      compareMaintenanceFullDeduction: 0,
      compareMaintenanceAfaAddition: 0,
      compareMaintenanceEtfSaleGross: 0,
      compareMaintenanceEtfSaleTax: 0,
      compareMaintenanceEtfSaleNet: 0,
      // Destinatärszahlungen Jahr 0
      distributionGross: 0,
      distributionTax: 0,
      distributionNet: 0,
      distributionEtfSaleGross: 0,
      distributionEtfSaleTax: 0,
      distributionEtfSaleNet: 0,
      compareIncomeTax: 0,
      additionalEndowmentGross: 0,
      additionalEndowmentGiftTax: 0,
      additionalEndowmentNet: 0,
      foundationEtfDistributionTax: 0,
      personEtfDistributionTax: 0,
      compareEtfDistributionTax: 0,
      etfOnlyEtfDistributionTax: 0,
      selfUseEtfDistributionTax: 0,
      foundationDirectShareBalance,
      foundationDirectShareLiquidationValue: foundationDirectShareBalance,
      directShareDividendKst: 0,
      directShareDividendGewSt: 0,
      foundationEtfCostPaid: 0,
      personEtfCostPaid: 0,
      compareEtfCostPaid: 0,
      etfOnlyEtfCostPaid: 0,
      selfUseEtfCostPaid: 0,
      guvRunningPropertyCost: 0,
    },
  ];

  for (let year = 1; year <= input.projectionYears; year += 1) {
    const currentPropertyValue =
      propertyValue * Math.pow(1 + (input.propertyAppreciationRate ?? 0), year);
    const yearPersonalTaxRate = getPersonalTaxRateForYear(input.personalTaxSteps, year);
    const inflationFactor = Math.pow(1 + input.inflationRate, year - 1);
    const yearlyRent = calculateYearlyRent({
      baseMonthlyRent: input.monthlyRent,
      year,
      rentModel: input.rentModel,
      rentGrowthRate: input.rentGrowthRate,
      inflationRate: input.inflationRate,
      rentSteps: input.rentSteps,
      vacancyRate: input.vacancyRate ?? 0,
    });
    const yearlyAdminCost = baseAnnualAdminCost * Math.pow(1 + costInflationRate, year - 1);
    const yearlyRunningPropertyCost = annualRunningPropertyCost * inflationFactor;

    let additionalEndowmentGross = 0;
    let additionalEndowmentGiftTax = 0;
    let additionalEndowmentNet = 0;
    for (const endowment of additionalEndowmentsByYear.get(year) ?? []) {
      const endowmentTax = endowment.taxPaid;
      const netAmount = endowment.amount - endowmentTax;
      additionalEndowmentGross += endowment.amount;
      additionalEndowmentGiftTax += endowmentTax;
      additionalEndowmentNet += netAmount;
      foundationCash += netAmount;
    }

    // Deferred-purchase check: buy property if ETF + loan now covers the full acquisition cost
    let propertyBoughtThisYear = false;
    let etfSaleForPurchase = 0;
    let etfSaleTaxForPurchase = 0;
    let etfSaleNetForPurchase = 0;

    if (deferredPurchase && !foundationOwnsProperty) {
      const { etfLiquidationValue: currentEtfLiq } = computeEtfSaleTaxData(
        foundationEtfBalance,
        foundationEtfContributions,
        foundationEtfTaxedGains,
        input.foundationEtfTaxRate,
        input.foundationEtfPartialExemptionRate,
      );

      if (currentEtfLiq + input.loanAmount >= propertyValue + inventoryValue + realEstateTax) {
        // Sell the portion of ETF needed to cover what the loan does not
        const neededFromEtf = Math.max(0, propertyValue + inventoryValue + realEstateTax - input.loanAmount);
        if (neededFromEtf > 0 && foundationEtfBalance > 0) {
          const saleResult = computePartialEtfSale(
            neededFromEtf,
            foundationEtfBalance,
            foundationEtfContributions,
            foundationEtfTaxedGains,
            input.foundationEtfTaxRate,
            input.foundationEtfPartialExemptionRate,
          );
          etfSaleForPurchase = saleResult.grossSale;
          etfSaleTaxForPurchase = saleResult.saleTax;
          etfSaleNetForPurchase = saleResult.netProceeds;
          foundationCash += saleResult.netProceeds;
          foundationEtfBalance -= saleResult.grossSale;
          foundationEtfContributions *= (1 - saleResult.fraction);
          foundationEtfTaxedGains *= (1 - saleResult.fraction);
        }

        // Take loan and buy property
        foundationCash += input.loanAmount;
        foundationCash -= propertyValue + inventoryValue + realEstateTax;
        remainingLoan = input.loanAmount;
        remainingDepreciableBuildingValue = depreciableBuildingBase;
        remainingInventoryValue = inventoryValue;
        effectiveDepreciableBase = depreciableBuildingBase;
        foundationOwnsProperty = true;
        purchaseYear = year;
        propertyBoughtThisYear = true;
      }
    }

    // Annual cash flows – branch on whether the foundation now owns the property
    let annualInterest;
    let scheduledRepaymentTarget;
    let annualDepreciation;
    let taxableResult;
    let foundationCashFlow;
    let scheduledRepayment = 0;
    let extraRepayment = 0;
    let lenderTax = 0;
    let lenderNetCashFlow = 0;
    let effectiveInterestAllowanceUsed = 0;
    let personRentPaidFromAssets = 0;
    let maintenanceCashOut = 0;
    let maintenanceFullDeduction = 0;
    let maintenanceSpreadDeduction = 0;
    let maintenanceAfaAddition = 0;
    let maintenanceEtfSaleGross = 0;
    let maintenanceEtfSaleTax = 0;
    let maintenanceEtfSaleNet = 0;

    const loanAtStartOfYear = remainingLoan;
    const prevFoundationCash = foundationCash;
    const isBulletRepaymentYear = input.bulletLoan && (
      input.bulletLoanReinvest
        ? (year % input.loanTermYears === 0 && year > 0)
        : (year === input.loanTermYears)
    );

    if (foundationOwnsProperty) {
      // Process maintenance events for this year
      const yearMaintenanceEvents = (input.maintenanceEvents ?? []).filter(
        (e) => e.year === year,
      );
      for (const evt of yearMaintenanceEvents) {
        maintenanceCashOut += evt.amount;
        const isAfaAddition = acquisitionMaintenanceExceeded && evt.year >= 1 && evt.year <= 3;
        if (isAfaAddition) {
          maintenanceAfaAddition += evt.amount;
          effectiveDepreciableBase += evt.amount;
          remainingDepreciableBuildingValue += evt.amount;
        } else if (evt.type === "full") {
          maintenanceFullDeduction += evt.amount;
        }
        // "spread" events are handled below via the spread-deduction accumulator
      }

      // Accumulate spread deductions from all spread maintenance events active in this year
      for (const evt of (input.maintenanceEvents ?? [])) {
        const isAfaAddition = acquisitionMaintenanceExceeded && evt.year >= 1 && evt.year <= 3;
        if (!isAfaAddition && evt.type === "spread" && year >= evt.year && year < evt.year + evt.spreadYears) {
          maintenanceSpreadDeduction += evt.amount / evt.spreadYears;
        }
      }

      // Maintenance must be funded before year-end ETF operations.
      // If the current cash balance is insufficient, sell ETF first so the
      // payment is explicitly covered and ETF returns are not earned on the
      // portion that must be liquidated.
      if (maintenanceCashOut > 0 && maintenanceCashOut > foundationCash && foundationEtfBalance > 0) {
        const maintenanceShortfall = maintenanceCashOut - foundationCash;
        const maintSale = computePartialEtfSale(
          maintenanceShortfall,
          foundationEtfBalance,
          foundationEtfContributions,
          foundationEtfTaxedGains,
          input.foundationEtfTaxRate,
          input.foundationEtfPartialExemptionRate,
        );
        maintenanceEtfSaleGross = maintSale.grossSale;
        maintenanceEtfSaleTax = maintSale.saleTax;
        maintenanceEtfSaleNet = maintSale.netProceeds;
        foundationCash += maintSale.netProceeds;
        foundationEtfBalance -= maintSale.grossSale;
        foundationEtfContributions *= (1 - maintSale.fraction);
        foundationEtfTaxedGains *= (1 - maintSale.fraction);
      }

      const yearLoanInterestRate = getLoanInterestRateForYear(
        input.loanInterestRate,
        input.loanInterestSteps,
        year,
      );
      annualInterest = remainingLoan * yearLoanInterestRate;
      const foundationDep = calculateYearlyDepreciation({
        method: input.depreciationMethod ?? "linear",
        remainingValue: remainingDepreciableBuildingValue,
        initialBase: effectiveDepreciableBase,
        linearRate: effectiveLinearDepreciationRate,
        ownershipYear: year - (purchaseYear ?? 0),
        switchedToLinear: foundationAfaSwitched,
        fixedLinearAmount: foundationAfaFixedLinear,
      });
      const foundationSonderAfa = calculateSonderAfa7b({
        enabled: Boolean(input.sonderAfa7b?.enabled),
        livingAreaSqm: input.sonderAfa7b?.livingAreaSqm ?? 0,
        buildingValue: input.buildingValue,
        ownershipYear: year - (purchaseYear ?? 0),
        remainingValue: Math.max(0, remainingDepreciableBuildingValue - foundationDep.amount),
      });
      const foundationBuildingDep = foundationDep.amount + foundationSonderAfa;
      const foundationInventoryDep = Math.min(
        remainingInventoryValue,
        inventoryValue / inventoryUsefulLifeYears,
      );
      const foundationListed7iDep = calculateListedBuildingAfa7i({
        modernizationCost: input.listedBuildingModernizationCost ?? 0,
        year: year - (purchaseYear ?? 0),
      });
      annualDepreciation =
        foundationBuildingDep + foundationInventoryDep + foundationListed7iDep;
      foundationAfaSwitched = foundationDep.switchedToLinear;
      foundationAfaFixedLinear = foundationDep.fixedLinearAmount;
      taxableResult =
        yearlyRent -
        yearlyAdminCost -
        yearlyRunningPropertyCost -
        annualInterest -
        annualDepreciation -
        maintenanceFullDeduction -
        maintenanceSpreadDeduction;
      // Operativer Liquiditätsüberschuss (ohne Tilgung, da Tilgung eine
      // reine Bilanzumschichtung ist und die operative Liquidität nicht mindert)
      foundationCashFlow =
        yearlyRent -
        yearlyAdminCost -
        yearlyRunningPropertyCost -
        annualInterest -
        maintenanceCashOut;
      const availableCashBeforeRepayment = foundationCash + foundationCashFlow;

      if (input.bulletLoan) {
        // Endfälliges Darlehen: kein Tilgungsplan, volle Rückzahlung am Laufzeitende
        // Bei Wiederanlage: Rückzahlung am Ende jeder Laufzeit (year % loanTermYears === 0)
        scheduledRepaymentTarget = isBulletRepaymentYear ? remainingLoan : 0;
        scheduledRepayment = scheduledRepaymentTarget;
        extraRepayment = 0;
      } else {
        scheduledRepaymentTarget = Math.min(
          remainingLoan,
          input.loanAmount * input.loanRepaymentRate,
        );
        // Business rule: normal repayment is always paid each year, even with negative cash.
        scheduledRepayment = scheduledRepaymentTarget;
        // Jährlichen Überschuss als Sondertilgung verwenden
        extraRepayment = input.surplusToRepayment
          ? Math.min(
              Math.max(0, availableCashBeforeRepayment - scheduledRepayment),
              remainingLoan - scheduledRepayment,
            )
          : 0;
      }

      const interestAllowanceUsed = Math.min(annualInterest, input.saverAllowance);
      const currentYearInterestTax = (annualInterest - interestAllowanceUsed) * yearPersonalTaxRate;

      personCumulativeGrossInterest += annualInterest;
      personCumulativeInterestTax += currentYearInterestTax;

      if (input.bulletLoan && !isBulletRepaymentYear) {
        // Endfälliges Darlehen: Einkommensteuer auf Zinsen wird bis zum Laufzeitende gestundet;
        // der Darlehensgeber zahlt innerhalb der Laufzeit keine Einkommensteuer auf Zinsen.
        lenderTax = 0;
        effectiveInterestAllowanceUsed = 0;
      } else if (input.bulletLoan && isBulletRepaymentYear) {
        // Am Laufzeitende: gesamte aufgelaufene Einkommensteuer auf Zinsen (inkl. laufendem Jahr)
        // wird als Einmalbetrag fällig.
        lenderTax = personCumulativeInterestTax;
        effectiveInterestAllowanceUsed = interestAllowanceUsed;
      } else {
        lenderTax = currentYearInterestTax;
        effectiveInterestAllowanceUsed = interestAllowanceUsed;
      }

      lenderNetCashFlow =
        scheduledRepayment + extraRepayment + (annualInterest - lenderTax);

      foundationCash = availableCashBeforeRepayment - scheduledRepayment - extraRepayment;
      remainingLoan -= scheduledRepayment + extraRepayment;
      remainingDepreciableBuildingValue = Math.max(
        0,
        remainingDepreciableBuildingValue - foundationBuildingDep,
      );
      remainingInventoryValue = Math.max(0, remainingInventoryValue - foundationInventoryDep);
      personCash += lenderNetCashFlow;
      if (input.lenderIsTenant && !input.tenantRentFromExternalFunds) {
        personRentPaidFromAssets = annualRent;
        personCash -= annualRent;
      }
    } else {
      // No property yet – only annual admin costs; ETF returns cover operating costs
      annualInterest = 0;
      scheduledRepaymentTarget = 0;
      annualDepreciation = 0;
      taxableResult = -yearlyAdminCost;
      foundationCashFlow = -yearlyAdminCost;
      foundationCash += foundationCashFlow;
    }

    // Vorbehaltsnießbrauch (§ 14 BewG): Ertrag fließt bis zum Ende der Nießbrauchsdauer an den Schenker
    if (usufructInfo && year <= usufructInfo.expectedDurationYears && usufructInfo.cappedAnnualYield > 0) {
      const usufructYieldThisYear = usufructInfo.cappedAnnualYield;
      foundationCash -= usufructYieldThisYear;
      taxableResult -= usufructYieldThisYear;
      personCash += usufructYieldThisYear * (1 - yearPersonalTaxRate);
    }

    // Körperschaftsteuer (KSt 15 % + SolZ 5,5 %) mit Verlustvortrag (§ 10d EStG i.V.m. § 8 KStG)
    // sowie optionale Gewerbesteuer (3,5 % Steuermesszahl × Hebesatz)
    let kstUsedCarryforward = 0;
    let kstBase = 0;
    let kstAmount = 0;
    let gewStAmount = 0;
    if (taxableResult >= 0) {
      kstUsedCarryforward = Math.min(taxLossCarryforward, taxableResult);
      kstBase = taxableResult - kstUsedCarryforward;
      taxLossCarryforward -= kstUsedCarryforward;
      kstAmount = kstBase * KST_COMBINED_RATE;
      gewStAmount = kstBase * (input.gewerbesteuerRate ?? 0);
      foundationCash -= kstAmount + gewStAmount;
    } else {
      taxLossCarryforward += Math.abs(taxableResult);
    }

    // Vergleichsszenario: Privatvermietung – Instandhaltungsereignisse
    let privateMaintCashOut = 0;
    let privateMaintFullDeduction = 0;
    let privateMaintSpreadDeduction = 0;
    let privateMaintAfaAddition = 0;
    let privateMaintEtfSaleGross = 0;
    let privateMaintEtfSaleTax = 0;
    let privateMaintEtfSaleNet = 0;

    for (const evt of (input.maintenanceEvents ?? []).filter((e) => e.year === year)) {
      privateMaintCashOut += evt.amount;
      const isAfaAddition = acquisitionMaintenanceExceeded && evt.year >= 1 && evt.year <= 3;
      if (isAfaAddition) {
        privateMaintAfaAddition += evt.amount;
        privateEffectiveDepreciableBase += evt.amount;
        privateRemainingDepreciableBuilding += evt.amount;
      } else if (evt.type === "full") {
        privateMaintFullDeduction += evt.amount;
      }
      // "spread" events are handled below
    }

    // Accumulate spread deductions from all spread maintenance events active in this year
    for (const evt of (input.maintenanceEvents ?? [])) {
      const isAfaAddition = acquisitionMaintenanceExceeded && evt.year >= 1 && evt.year <= 3;
      if (!isAfaAddition && evt.type === "spread" && year >= evt.year && year < evt.year + evt.spreadYears) {
        privateMaintSpreadDeduction += evt.amount / evt.spreadYears;
      }
    }

    // Fund private maintenance from compare ETF if cash is insufficient
    if (privateMaintCashOut > 0 && privateMaintCashOut > privateCash && compareEtfBalance > 0) {
      const privateMaintenanceShortfall = privateMaintCashOut - privateCash;
      const privateMaintSale = computePartialEtfSale(
        privateMaintenanceShortfall,
        compareEtfBalance,
        compareEtfContributions,
        compareEtfTaxedGains,
        input.privateEtfTaxRate,
        input.privateEtfPartialExemptionRate,
      );
      privateMaintEtfSaleGross = privateMaintSale.grossSale;
      privateMaintEtfSaleTax = privateMaintSale.saleTax;
      privateMaintEtfSaleNet = privateMaintSale.netProceeds;
      privateCash += privateMaintSale.netProceeds;
      compareEtfBalance -= privateMaintSale.grossSale;
      compareEtfContributions *= 1 - privateMaintSale.fraction;
      compareEtfTaxedGains *= 1 - privateMaintSale.fraction;
    }

    privateCash -= privateMaintCashOut;

    // Vergleichsszenario: Privatvermietung – kein Darlehen, keine Verwaltungskosten, Steuern auf Miete
    const privateDep = calculateYearlyDepreciation({
      method: input.depreciationMethod ?? "linear",
      remainingValue: privateRemainingDepreciableBuilding,
      initialBase: privateEffectiveDepreciableBase,
      linearRate: effectiveLinearDepreciationRate,
      ownershipYear: year,
      switchedToLinear: privateAfaSwitched,
      fixedLinearAmount: privateAfaFixedLinear,
    });
    const privateSonderAfa = calculateSonderAfa7b({
      enabled: Boolean(input.sonderAfa7b?.enabled),
      livingAreaSqm: input.sonderAfa7b?.livingAreaSqm ?? 0,
      buildingValue: input.buildingValue,
      ownershipYear: year,
      remainingValue: Math.max(0, privateRemainingDepreciableBuilding - privateDep.amount),
    });
    const privateBuildingDep = privateDep.amount + privateSonderAfa;
    const privateInventoryDep = Math.min(
      privateRemainingInventoryValue,
      inventoryValue / inventoryUsefulLifeYears,
    );
    const privateDepreciation = privateBuildingDep + privateInventoryDep;
    privateAfaSwitched = privateDep.switchedToLinear;
    privateAfaFixedLinear = privateDep.fixedLinearAmount;
    const privateTaxableRentalIncome =
      yearlyRent -
      yearlyRunningPropertyCost -
      privateDepreciation -
      privateMaintFullDeduction -
      privateMaintSpreadDeduction;
    const privateIncomeTax = privateTaxableRentalIncome * yearPersonalTaxRate;
    privateCash += yearlyRent - yearlyRunningPropertyCost - privateIncomeTax;
    privateRemainingDepreciableBuilding = Math.max(
      0,
      privateRemainingDepreciableBuilding - privateBuildingDep,
    );
    privateRemainingInventoryValue = Math.max(
      0,
      privateRemainingInventoryValue - privateInventoryDep,
    );

    const buildingDepreciableValue = remainingDepreciableBuildingValue;
    const buildingBookValue = foundationOwnsProperty
      ? buildingDepreciableValue + landBookBase
      : 0;

    // Direktaktien (§ 8b KStG / § 9 Nr. 2a GewStG)
    let directShareDividendKst = 0;
    let directShareDividendGewSt = 0;
    let foundationDirectShareLiquidationValue = foundationDirectShareBalance;
    if (directShareEnabled && foundationDirectShareBalance > 0) {
      const dividendGross =
        foundationDirectShareBalance * Math.max(0, directShareConfig.dividendYield ?? 0);
      const priceGrowth =
        foundationDirectShareBalance * Math.max(0, directShareConfig.priceGrowthRate ?? 0);
      const divTaxes = calculateDirectShareTaxes({
        dividendGross,
        capitalGainGross: 0,
        holdingPercent: directShareConfig.holdingPercent ?? 10,
        gewerbesteuerRate: input.gewerbesteuerRate ?? 0,
      });
      directShareDividendKst = divTaxes.dividendKst;
      directShareDividendGewSt = divTaxes.dividendGewSt;
      const dividendNet = dividendGross - directShareDividendKst - directShareDividendGewSt;
      foundationDirectShareBalance += priceGrowth + dividendNet;
      foundationDirectShareBasis += dividendNet;
      const unrealizedGain = Math.max(0, foundationDirectShareBalance - foundationDirectShareBasis);
      const liquidationTax = calculateDirectShareTaxes({
        dividendGross: 0,
        capitalGainGross: unrealizedGain,
        holdingPercent: directShareConfig.holdingPercent ?? 10,
        gewerbesteuerRate: input.gewerbesteuerRate ?? 0,
      }).totalTax;
      foundationDirectShareLiquidationValue = foundationDirectShareBalance - liquidationTax;
    }

    // Erbersatzsteuer: Auslösung alle 30 Jahre (frühestens Jahr 30, nie Jahr 0)
    const erbersatzInstallment = input.erbersatzInstallment ?? true;
    let erbsTriggeredAmount = 0;
    const isErbsTriggerYear = year > 0 && year % ERBERSATZ_CYCLE_YEARS === 0;
    if (isErbsTriggerYear) {
      const { etfLiquidationValue: foundationEtfLiquidationForErbs } = computeEtfSaleTaxData(
        foundationEtfBalance,
        foundationEtfContributions,
        foundationEtfTaxedGains,
        input.foundationEtfTaxRate,
        input.foundationEtfPartialExemptionRate,
      );
      const netWealthForErbs = foundationOwnsProperty
        ? foundationCash +
          foundationEtfLiquidationForErbs +
          foundationDirectShareLiquidationValue +
          currentPropertyValue -
          remainingLoan
        : foundationCash +
          foundationEtfLiquidationForErbs +
          foundationDirectShareLiquidationValue;
      const perChildTaxable = Math.max(
        0,
        netWealthForErbs / ERBERSATZ_CHILDREN - ERBERSATZ_CHILD_ALLOWANCE,
      );
      erbsTriggeredAmount = ERBERSATZ_CHILDREN * calculateGiftTaxByBrackets(perChildTaxable, ERBERSATZ_TAX_CLASS);
      erbsRemainingLiability += erbsTriggeredAmount;
      erbsCurrentCycleAmount = erbsTriggeredAmount;
      if (erbersatzInstallment) {
        // Ratenzahlung über 30 Jahre mit 5,5 % Verrentung (§ 24 ErbStG), erster Teilbetrag sofort fällig
        const r = ERBERSATZ_INSTALLMENT_INTEREST_RATE;
        const annuityFactor = r / ((1 + r) * (1 - Math.pow(1 + r, -ERBERSATZ_CYCLE_YEARS)));
        erbsCurrentInstallment = erbsTriggeredAmount * annuityFactor;
      } else {
        erbsCurrentInstallment = erbsTriggeredAmount;
      }
    } else if (erbersatzInstallment && erbsRemainingLiability > 0) {
      erbsRemainingLiability *= 1 + ERBERSATZ_INSTALLMENT_INTEREST_RATE;
    }

    // Erbersatzsteuer: Jahresrate oder Einmalbetrag auszahlen
    let erbsInstallmentPaid = 0;
    if (erbsRemainingLiability > 0) {
      erbsInstallmentPaid = Math.min(erbsCurrentInstallment, erbsRemainingLiability);
      foundationCash -= erbsInstallmentPaid;
      erbsRemainingLiability -= erbsInstallmentPaid;
      if (erbsRemainingLiability <= 1e-6) {
        erbsRemainingLiability = 0;
        erbsCurrentInstallment = 0;
        erbsCurrentCycleAmount = 0;
      }
    }
    const erbsInstallmentShare =
      erbsCurrentCycleAmount > 0 ? Math.min(1, erbsInstallmentPaid / erbsCurrentCycleAmount) : 0;

    // Destinatärszahlungen (§ 20 Abs. 1 Nr. 9 EStG): jährliche Ausschüttung nach KSt
    let distributionGross = 0;
    let distributionTax = 0;
    let distributionNet = 0;
    let distributionEtfSaleGross = 0;
    let distributionEtfSaleTax = 0;
    let distributionEtfSaleNet = 0;

    const erbersatzTimingBoost = input.erbersatzTimingBoost ?? null;
    let extraDistributionThisYear = 0;
    if (
      erbersatzTimingBoost &&
      erbersatzTimingBoost.extraDistribution > 0 &&
      erbersatzTimingBoost.windowYears > 0
    ) {
      const windowYears = Math.min(
        ERBERSATZ_CYCLE_YEARS - 1,
        Math.max(1, Math.round(erbersatzTimingBoost.windowYears)),
      );
      const yearInCycle = year % ERBERSATZ_CYCLE_YEARS;
      if (yearInCycle > 0 && yearInCycle >= ERBERSATZ_CYCLE_YEARS - windowYears) {
        extraDistributionThisYear = erbersatzTimingBoost.extraDistribution;
      }
    }
    const effectiveAnnualDistribution = (input.annualDistribution || 0) + extraDistributionThisYear;

    if (effectiveAnnualDistribution > 0) {
      distributionGross = effectiveAnnualDistribution;

      // Ausschüttung aus ETF finanzieren, falls Cash nicht ausreicht
      if (distributionGross > foundationCash && foundationEtfBalance > 0) {
        const distShortfall = distributionGross - foundationCash;
        const distSale = computePartialEtfSale(
          distShortfall,
          foundationEtfBalance,
          foundationEtfContributions,
          foundationEtfTaxedGains,
          input.foundationEtfTaxRate,
          input.foundationEtfPartialExemptionRate,
        );
        distributionEtfSaleGross = distSale.grossSale;
        distributionEtfSaleTax = distSale.saleTax;
        distributionEtfSaleNet = distSale.netProceeds;
        foundationCash += distSale.netProceeds;
        foundationEtfBalance -= distSale.grossSale;
        foundationEtfContributions *= (1 - distSale.fraction);
        foundationEtfTaxedGains *= (1 - distSale.fraction);
      }

      // Steuer auf Destinatärsebene (§ 20 Abs. 1 Nr. 9 EStG; Abgeltungsteuer oder Günstigerprüfung § 32d Abs. 6 EStG)
      if (Array.isArray(input.destinatarProfiles) && input.destinatarProfiles.length > 0) {
        const splitResult = calculateOptimalDistributionSplit({
          totalGross: distributionGross,
          beneficiaries: input.destinatarProfiles,
          taxRate: input.destinatarTaxRate,
          useGuenstigerpruefung: Boolean(input.destinatarUseGuenstigerpruefung),
        });
        distributionTax = splitResult.totalTax;
      } else {
        const effectiveRate = calculateEffectiveDestinatarTaxRate({
          flatTaxRate: input.destinatarTaxRate,
          personalTaxRate: input.destinatarPersonalTaxRate ?? null,
          useGuenstigerpruefung: Boolean(input.destinatarUseGuenstigerpruefung),
        });
        const perPersonGross = distributionGross / input.destinatarCount;
        const taxablePerPerson = Math.max(0, perPersonGross - input.destinatarSaverAllowance);
        const taxPerPerson = taxablePerPerson * effectiveRate;
        distributionTax = taxPerPerson * input.destinatarCount;
      }
      distributionNet = distributionGross - distributionTax;

      // Brutto-Ausschüttung mindert Stiftungsliquidität
      foundationCash -= distributionGross;
    }

    // Vorabpauschale Verlustvortrag: Verbleibender Verlustvortrag wird gegen steuerpflichtige
    // Vorabpauschale-Einkünfte verrechnet (§ 10d EStG i.V.m. § 8 KStG).
    // Schätzung auf Basis des aktuellen ETF-Bestands vor Jahresrendite (stimmt exakt bei
    // typischen Renditen über dem Basisertrag, da dann der Basisertrag die Obergrenze ist).
    // In Randfällen (Rendite < Basisertrag) kann die Schätzung den tatsächlichen Wert
    // leicht übersteigen; der tatsächlich genutzte Anteil wird nach applyEtfYear korrigiert.
    const etfDistributionYield = Math.max(0, input.etfDistributionYield ?? 0);
    const foundationEtfVorabBase = foundationEtfBalance;
    const foundationVorabTaxableGainEst = Math.max(
      0,
      Math.max(
        0,
        Math.min(
          foundationEtfBalance * input.etfReturnRate,
          foundationEtfBalance * input.etfBasisInterestRate * ETF_VORABPAUSCHALE_BASIS_FACTOR,
        ) - foundationEtfBalance * etfDistributionYield,
      ) * (1 - input.foundationEtfPartialExemptionRate),
    );
    const foundationVorabCarryforwardUsed = Math.min(taxLossCarryforward, foundationVorabTaxableGainEst);
    taxLossCarryforward -= foundationVorabCarryforwardUsed;

    const cashReserveMonths = Math.max(0, input.cashReserveMonths ?? 0);
    const cashReserveInterestRate = Math.max(0, input.cashReserveInterestRate ?? 0.02);
    const targetCashReserve =
      cashReserveMonths > 0
        ? (yearlyAdminCost + yearlyRunningPropertyCost) * (cashReserveMonths / 12)
        : 0;
    let retainedCashReserve = 0;
    if (targetCashReserve > 0 && foundationCash > 0) {
      retainedCashReserve = Math.min(foundationCash, targetCashReserve);
      const reserveGrossInterest = retainedCashReserve * cashReserveInterestRate;
      const reserveInterestTax = reserveGrossInterest * KST_COMBINED_RATE;
      foundationCash += reserveGrossInterest - reserveInterestTax;
    }
    const etfSweepCash =
      targetCashReserve > 0 ? Math.max(0, foundationCash - retainedCashReserve) : foundationCash;

    const foundationEtf = applyEtfYear({
      cash: etfSweepCash,
      etfBalance: foundationEtfBalance,
      etfContributions: foundationEtfContributions,
      etfTaxedGains: foundationEtfTaxedGains,
      returnRate: input.etfReturnRate,
      costRatio: input.etfCostRatio ?? 0,
      basisInterestRate: input.etfBasisInterestRate,
      taxRate: input.foundationEtfTaxRate,
      partialExemptionRate: input.foundationEtfPartialExemptionRate,
      distributionYield: etfDistributionYield,
    });
    foundationCash =
      targetCashReserve > 0
        ? retainedCashReserve + foundationEtf.cashAfterInvestment
        : foundationEtf.cashAfterInvestment;
    // Anpassen des Verlustvortrags auf den tatsächlich genutzten Anteil (für Randfall: Schätzung > Ist).
    const actualFoundationVorabCarryforwardUsed = Math.min(
      foundationVorabCarryforwardUsed,
      foundationEtf.vorabTaxableGain,
    );
    taxLossCarryforward += foundationVorabCarryforwardUsed - actualFoundationVorabCarryforwardUsed;
    const foundationVorabTaxCredit = actualFoundationVorabCarryforwardUsed * input.foundationEtfTaxRate;
    foundationEtfBalance = foundationEtf.etfBalanceAfterTax + foundationVorabTaxCredit;
    foundationEtfContributions = foundationEtf.etfContributionsAfterInvestment;
    foundationEtfTaxedGains = foundationEtf.etfTaxedGainsAfterYear;

    // Wiederanlage des endfälligen Darlehens: Am Ende jeder Laufzeit wird nur das
    // zurückgegebene Darlehen plus die Netto-Zinsen (nach Steuer) wieder als neues
    // Darlehen in die Stiftung angelegt. Die ETFs des Darlehensgebers werden nicht
    // verkauft – der in personCash liegende Betrag (zurückgezahltes Kapital +
    // diesjähriger Netto-Zins) ist genau der Wiederanlagebetrag.
    if (input.bulletLoanReinvest && isBulletRepaymentYear) {
      const reinvestmentAmount = personCash;
      foundationCash += reinvestmentAmount;
      remainingLoan = reinvestmentAmount;
      personCash = 0;

      // Kumulative Zinstracker für den nächsten Zyklus zurücksetzen
      personCumulativeGrossInterest = 0;
      personCumulativeInterestTax = 0;
    }

    const personEtfSaverAllowance = input.saverAllowance - effectiveInterestAllowanceUsed;
    const personEtf = applyEtfYear({
      cash: personCash,
      etfBalance: personEtfBalance,
      etfContributions: personEtfContributions,
      etfTaxedGains: personEtfTaxedGains,
      returnRate: input.etfReturnRate,
      costRatio: input.etfCostRatio ?? 0,
      basisInterestRate: input.etfBasisInterestRate,
      taxRate: input.privateEtfTaxRate,
      partialExemptionRate: input.privateEtfPartialExemptionRate,
      saverAllowance: personEtfSaverAllowance,
      lossCarryforward: personEtfLossCarryforward,
      distributionYield: etfDistributionYield,
    });
    personCash = personEtf.cashAfterInvestment;
    personEtfBalance = personEtf.etfBalanceAfterTax;
    personEtfContributions = personEtf.etfContributionsAfterInvestment;
    personEtfTaxedGains = personEtf.etfTaxedGainsAfterYear;
    personEtfLossCarryforward = personEtf.etfLossCarryforwardAfterYear;

    const compareEtf = applyEtfYear({
      cash: privateCash,
      etfBalance: compareEtfBalance,
      etfContributions: compareEtfContributions,
      etfTaxedGains: compareEtfTaxedGains,
      returnRate: input.etfReturnRate,
      costRatio: input.etfCostRatio ?? 0,
      basisInterestRate: input.etfBasisInterestRate,
      taxRate: input.privateEtfTaxRate,
      partialExemptionRate: input.privateEtfPartialExemptionRate,
      saverAllowance: input.saverAllowance,
      lossCarryforward: compareEtfLossCarryforward,
      distributionYield: etfDistributionYield,
    });
    privateCash = compareEtf.cashAfterInvestment;
    compareEtfBalance = compareEtf.etfBalanceAfterTax;
    compareEtfContributions = compareEtf.etfContributionsAfterInvestment;
    compareEtfTaxedGains = compareEtf.etfTaxedGainsAfterYear;
    compareEtfLossCarryforward = compareEtf.etfLossCarryforwardAfterYear;

    const etfOnlyEtf = applyEtfYear({
      cash: etfOnlyCash,
      etfBalance: etfOnlyEtfBalance,
      etfContributions: etfOnlyEtfContributions,
      etfTaxedGains: etfOnlyEtfTaxedGains,
      returnRate: input.etfReturnRate,
      costRatio: input.etfCostRatio ?? 0,
      basisInterestRate: input.etfBasisInterestRate,
      taxRate: input.privateEtfTaxRate,
      partialExemptionRate: input.privateEtfPartialExemptionRate,
      saverAllowance: input.saverAllowance,
      lossCarryforward: etfOnlyEtfLossCarryforward,
      distributionYield: etfDistributionYield,
    });
    etfOnlyCash = etfOnlyEtf.cashAfterInvestment;
    etfOnlyEtfBalance = etfOnlyEtf.etfBalanceAfterTax;
    etfOnlyEtfContributions = etfOnlyEtf.etfContributionsAfterInvestment;
    etfOnlyEtfTaxedGains = etfOnlyEtf.etfTaxedGainsAfterYear;
    etfOnlyEtfLossCarryforward = etfOnlyEtf.etfLossCarryforwardAfterYear;

    // Selbstnutzung: Instandhaltungsereignisse (kein Steuerabzug, da Eigennutzung)
    let selfUseMaintCashOut = 0;
    let selfUseMaintEtfSaleGross = 0;
    let selfUseMaintEtfSaleTax = 0;
    let selfUseMaintEtfSaleNet = 0;

    for (const evt of (input.maintenanceEvents ?? []).filter((e) => e.year === year)) {
      selfUseMaintCashOut += evt.amount;
    }

    // Selbstnutzung: jährliche KfW-Tilgung und -Zinsen
    let selfUseKfwInterest = 0;
    let selfUseKfwRepayment = 0;
    if (selfUseRemainingKfwLoan > 0) {
      selfUseKfwInterest = selfUseRemainingKfwLoan * selfUseKfwLoanInterestRate;
      const scheduledKfwRepayment =
        selfUseKfwLoanTermYears > 0
          ? selfUseKfwLoanAmount / selfUseKfwLoanTermYears
          : selfUseRemainingKfwLoan;
      selfUseKfwRepayment = Math.min(scheduledKfwRepayment, selfUseRemainingKfwLoan);
      selfUseCash -= selfUseKfwInterest + selfUseKfwRepayment;
      selfUseRemainingKfwLoan = Math.max(0, selfUseRemainingKfwLoan - selfUseKfwRepayment);
    }

    // Instandhaltung aus ETF finanzieren, wenn Kasse nicht ausreicht
    if (selfUseMaintCashOut > 0 && selfUseMaintCashOut > selfUseCash && selfUseEtfBalance > 0) {
      const selfUseMaintShortfall = selfUseMaintCashOut - selfUseCash;
      const selfUseMaintSale = computePartialEtfSaleWithLoss(
        selfUseMaintShortfall,
        selfUseEtfBalance,
        selfUseEtfContributions,
        selfUseEtfTaxedGains,
        input.privateEtfTaxRate,
        input.privateEtfPartialExemptionRate,
        selfUseEtfLossCarryforward,
      );
      selfUseMaintEtfSaleGross = selfUseMaintSale.grossSale;
      selfUseMaintEtfSaleTax = selfUseMaintSale.saleTax;
      selfUseMaintEtfSaleNet = selfUseMaintSale.netProceeds;
      selfUseCash += selfUseMaintSale.netProceeds;
      selfUseEtfBalance -= selfUseMaintSale.grossSale;
      selfUseEtfContributions *= 1 - selfUseMaintSale.fraction;
      selfUseEtfTaxedGains *= 1 - selfUseMaintSale.fraction;
      selfUseEtfLossCarryforward =
        selfUseEtfLossCarryforward -
        selfUseMaintSale.usedLossCarryforward +
        selfUseMaintSale.realizedLoss;
    }

    selfUseCash -= selfUseMaintCashOut;

    // Selbstnutzung: kein Mietvorteil – fairer Vergleich ohne Miete/gesparte Miete
    const selfUseEtf = applyEtfYear({
      cash: selfUseCash,
      etfBalance: selfUseEtfBalance,
      etfContributions: selfUseEtfContributions,
      etfTaxedGains: selfUseEtfTaxedGains,
      returnRate: input.etfReturnRate,
      costRatio: input.etfCostRatio ?? 0,
      basisInterestRate: input.etfBasisInterestRate,
      taxRate: input.privateEtfTaxRate,
      partialExemptionRate: input.privateEtfPartialExemptionRate,
      saverAllowance: input.saverAllowance,
      lossCarryforward: selfUseEtfLossCarryforward,
      distributionYield: etfDistributionYield,
    });
    selfUseCash = selfUseEtf.cashAfterInvestment;
    selfUseEtfBalance = selfUseEtf.etfBalanceAfterTax;
    selfUseEtfContributions = selfUseEtf.etfContributionsAfterInvestment;
    selfUseEtfTaxedGains = selfUseEtf.etfTaxedGainsAfterYear;
    selfUseEtfLossCarryforward = selfUseEtf.etfLossCarryforwardAfterYear;

    rows.push({
      year,
      foundationCash,
      foundationEtfBalance,
      foundationEtfLiquidationValue: foundationEtf.etfLiquidationValue,
      foundationEtfInvestment: foundationEtf.etfInvestment,
      foundationEtfDeficitSaleGross: foundationEtf.etfDeficitSaleGross,
      foundationEtfDeficitSaleTax: foundationEtf.etfDeficitSaleTax,
      foundationEtfDeficitSaleNet: foundationEtf.etfDeficitSaleNet,
      foundationEtfTaxableSaleGain: foundationEtf.taxableSaleGain,
      foundationGrossEtfReturn: foundationEtf.grossEtfReturn,
      foundationEtfVorabBase: foundationEtfVorabBase,
      foundationVorabTax: foundationEtf.vorabTax - foundationVorabTaxCredit,
      foundationVorabTaxCredit: foundationVorabTaxCredit,
      foundationEtfSaleTax: foundationEtf.saleTax,
      foundationCashFlow,
      taxableResult,
      propertyMarketValue: currentPropertyValue,
      foundationWealth:
        foundationCash +
        foundationEtf.etfLiquidationValue +
        foundationDirectShareLiquidationValue +
        (foundationOwnsProperty ? currentPropertyValue : 0) -
        remainingLoan -
        erbsRemainingLiability,
      remainingLoan,
      personNetCashFlow: lenderNetCashFlow - personRentPaidFromAssets,
      personAssetPosition: remainingLoan + personCash + personEtf.etfLiquidationValue,
      personCash,
      personEtfBalance,
      personEtfLiquidationValue: personEtf.etfLiquidationValue,
      personEtfInvestment: personEtf.etfInvestment,
      personEtfTaxableSaleGain: personEtf.taxableSaleGain,
      personGrossEtfReturn: personEtf.grossEtfReturn,
      personVorabTax: personEtf.vorabTax,
      personEtfSaleTax: personEtf.saleTax,
      // GuV Stiftung
      guvRent: foundationOwnsProperty ? yearlyRent : 0,
      guvAdminCost: yearlyAdminCost,
      guvInterest: annualInterest,
      guvDepreciation: annualDepreciation,
      guvResult: taxableResult,
      guvMaintenanceCashOut: maintenanceCashOut,
      guvMaintenanceFullDeduction: maintenanceFullDeduction,
      guvMaintenanceSpreadDeduction: maintenanceSpreadDeduction,
      guvMaintenanceAfaAddition: maintenanceAfaAddition,
      guvMaintenanceEtfSaleGross: maintenanceEtfSaleGross,
      guvMaintenanceEtfSaleTax: maintenanceEtfSaleTax,
      guvMaintenanceEtfSaleNet: maintenanceEtfSaleNet,
      guvKstAmount: kstAmount,
      guvGewStAmount: gewStAmount,
      guvKstBase: kstBase,
      guvKstUsedCarryforward: kstUsedCarryforward,
      guvLossCarryforward: taxLossCarryforward,
      loanAtStartOfYear,
      scheduledRepayment,
      extraRepayment,
      prevFoundationCash,
      // GuV Person
      personGuvInterest: annualInterest,
      personGuvTax: lenderTax,
      personGuvResult: annualInterest - lenderTax,
      personRentPaidFromAssets,
      personalTaxRate: yearPersonalTaxRate,
      // Bilanz
      buildingDepreciableValue,
      buildingBookValue,
      totalAssets:
        foundationCash +
        foundationEtf.etfLiquidationValue +
        foundationDirectShareLiquidationValue +
        buildingBookValue,
      equity:
        foundationCash +
        foundationEtf.etfLiquidationValue +
        foundationDirectShareLiquidationValue +
        buildingBookValue -
        remainingLoan -
        erbsRemainingLiability,
      // Erbersatzsteuer
      erbsTriggeredAmount,
      erbsInstallmentShare,
      erbsCurrentCycleAmount,
      erbsInstallmentPaid,
      erbsRemainingLiability,
      // Vergleichsvermögen Privatvermietung
      compareWealth: privateCash + compareEtf.etfLiquidationValue + currentPropertyValue,
      compareEtfBalance,
      compareEtfLiquidationValue: compareEtf.etfLiquidationValue,
      compareEtfInvestment: compareEtf.etfInvestment,
      compareEtfTaxableSaleGain: compareEtf.taxableSaleGain,
      compareGrossEtfReturn: compareEtf.grossEtfReturn,
      compareVorabTax: compareEtf.vorabTax,
      compareEtfSaleTax: compareEtf.saleTax,
      compareMaintenanceCashOut: privateMaintCashOut,
      compareMaintenanceFullDeduction: privateMaintFullDeduction,
      compareMaintenanceSpreadDeduction: privateMaintSpreadDeduction,
      compareMaintenanceAfaAddition: privateMaintAfaAddition,
      compareMaintenanceEtfSaleGross: privateMaintEtfSaleGross,
      compareMaintenanceEtfSaleTax: privateMaintEtfSaleTax,
      compareMaintenanceEtfSaleNet: privateMaintEtfSaleNet,
      // Vergleichsvermögen ETF-only (ohne Immobilie, gleiches Startkapital)
      etfOnlyWealth: etfOnlyCash + etfOnlyEtf.etfLiquidationValue,
      etfOnlyEtfBalance,
      etfOnlyEtfLiquidationValue: etfOnlyEtf.etfLiquidationValue,
      etfOnlyVorabTax: etfOnlyEtf.vorabTax,
      etfOnlyEtfSaleTax: etfOnlyEtf.saleTax,
      // Vergleichsvermögen Selbstnutzung (Eigennutzung ohne AfA, gesparte Miete)
      selfUseWealth:
        selfUseCash + selfUseEtf.etfLiquidationValue + currentPropertyValue - selfUseRemainingKfwLoan,
      selfUseEtfBalance,
      selfUseEtfLiquidationValue: selfUseEtf.etfLiquidationValue,
      selfUseVorabTax: selfUseEtf.vorabTax,
      selfUseEtfSaleTax: selfUseEtf.saleTax,
      selfUseMaintCashOut,
      selfUseMaintEtfSaleGross,
      selfUseMaintEtfSaleTax,
      selfUseMaintEtfSaleNet,
      selfUseRemainingKfwLoan,
      selfUseKfwInterest,
      selfUseKfwRepayment,
      // Deferred-purchase fields
      propertyOwned: foundationOwnsProperty,
      propertyBoughtThisYear,
      etfSaleForPurchase,
      etfSaleTaxForPurchase,
      etfSaleNetForPurchase,
      personCumulativeGrossInterest,
      personCumulativeInterestTax,
      // Destinatärszahlungen
      distributionGross,
      distributionTax,
      distributionNet,
      distributionEtfSaleGross,
      distributionEtfSaleTax,
      distributionEtfSaleNet,
      privateBookValue:
        privateRemainingDepreciableBuilding +
        input.landValue +
        (input.comparePaysRealEstateTax ? realEstateTaxLandPortion : 0),
      compareIncomeTax: privateIncomeTax,
      additionalEndowmentGross,
      additionalEndowmentGiftTax,
      additionalEndowmentNet,
      foundationEtfDistributionTax: foundationEtf.etfDistributionTax,
      personEtfDistributionTax: personEtf.etfDistributionTax,
      compareEtfDistributionTax: compareEtf.etfDistributionTax,
      etfOnlyEtfDistributionTax: etfOnlyEtf.etfDistributionTax,
      selfUseEtfDistributionTax: selfUseEtf.etfDistributionTax,
      foundationDirectShareBalance,
      foundationDirectShareLiquidationValue,
      directShareDividendKst,
      directShareDividendGewSt,
      foundationEtfCostPaid: foundationEtf.etfCostPaid,
      personEtfCostPaid: personEtf.etfCostPaid,
      compareEtfCostPaid: compareEtf.etfCostPaid,
      etfOnlyEtfCostPaid: etfOnlyEtf.etfCostPaid,
      selfUseEtfCostPaid: selfUseEtf.etfCostPaid,
      guvRunningPropertyCost: foundationOwnsProperty ? yearlyRunningPropertyCost : 0,
    });
  }

  const exitYearInput = Math.round(input.propertyExitYear ?? 0);
  let propertyExitComparison = null;
  if (exitYearInput > 0 && propertyValue > 0 && rows.length > 1) {
    const clampedExitYear = Math.min(exitYearInput, input.projectionYears);
    const exitRow = rows[clampedExitYear];
    if (exitRow) {
      propertyExitComparison = computePropertyExitComparison({
        salePrice: exitRow.propertyMarketValue ?? propertyValue,
        foundationBookValue: exitRow.buildingBookValue,
        privateBookValue: exitRow.privateBookValue,
        exitYear: clampedExitYear,
        personalTaxRate: exitRow.personalTaxRate,
      });
    }
  }

  return {
    input,
    giftTaxAllowance,
    taxableGiftBase,
    annualRent,
    foundationSetupCost,
    giftTax,
    effectiveGiftTaxRate: taxableGiftBase > 0 ? giftTax / taxableGiftBase : 0,
    realEstateTax,
    realEstateTaxBuildingPortion,
    realEstateTaxLandPortion,
    depreciableBuildingBase,
    privateRealEstateTax,
    privateDepreciableBuildingBase,
    propertyValue,
    initialCash,
    deferredPurchase,
    purchaseYear,
    annualDepreciationBase:
      depreciableBuildingBase *
        ((input.depreciationMethod ?? "linear") === "degressive"
          ? DEGRESSIVE_AFA_RATE
          : effectiveLinearDepreciationRate) +
      (inventoryValue > 0 ? inventoryValue / inventoryUsefulLifeYears : 0),
    propertyExitComparison,
    acquisitionMaintenanceLimit,
    acquisitionMaintenanceFirst3YearsTotal,
    acquisitionMaintenanceExceeded,
    acquisitionMaintenanceExcessAmount,
    rows,
  };
}

export function calculateBreakEvenYear(rows, compareType = "rental", includeRealEstate = false) {
  if (!Array.isArray(rows) || rows.length <= 1) return null;
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const compareWealth =
      !includeRealEstate || compareType === "etfOnly"
        ? row.etfOnlyWealth
        : compareType === "selfUse"
          ? row.selfUseWealth
          : row.compareWealth;
    if (row.foundationWealth + row.personAssetPosition >= compareWealth) {
      return { year: row.year, index: i };
    }
  }
  return null;
}

export function calculateSensitivityMatrix2D(
  input,
  compareType = "rental",
  includeRealEstate = false,
) {
  const etfOffsets = [-0.02, -0.01, 0, 0.01, 0.02];
  const loanOffsets = [-0.01, -0.005, 0, 0.005, 0.01];
  const etfRates = etfOffsets.map((offset) => Math.max(0, (input.etfReturnRate ?? 0) + offset));
  const loanRates = loanOffsets.map((offset) =>
    Math.max(0, (input.loanInterestRate ?? 0) + offset),
  );

  const cells = etfRates.map((etfReturnRate, rIdx) =>
    loanRates.map((loanInterestRate, cIdx) => {
      const sim = calculateProjection({
        ...input,
        etfReturnRate,
        loanInterestRate,
        loanInterestSteps: [],
      });
      const lastRow = sim.rows[sim.rows.length - 1];
      const compareWealth = !lastRow
        ? 0
        : !includeRealEstate || compareType === "etfOnly"
          ? lastRow.etfOnlyWealth
          : compareType === "selfUse"
            ? lastRow.selfUseWealth
            : lastRow.compareWealth;
      const outcomeDelta = lastRow
        ? lastRow.foundationWealth + lastRow.personAssetPosition - compareWealth
        : 0;
      return {
        etfRate: etfReturnRate,
        loanRate: loanInterestRate,
        outcomeDelta,
        isBase: rIdx === 2 && cIdx === 2,
      };
    }),
  );

  return { etfRates, loanRates, cells };
}

export const TAX_BREAKDOWN_ITEMS = [
  { key: "giftTax", label: "Schenkungsteuer", color: "#8b5cf6" },
  { key: "erbersatzsteuer", label: "Erbersatzsteuer", color: "#ec4899" },
  { key: "kst", label: "Körperschaftsteuer + SolZ", color: "#0f766e" },
  { key: "gewerbesteuer", label: "Gewerbesteuer", color: "#14b8a6" },
  { key: "capitalGainsTax", label: "Kapitalertragsteuer / Abgeltungsteuer", color: "#0284c7" },
  { key: "churchTax", label: "Kirchensteuer", color: "#6366f1" },
  { key: "realEstateTax", label: "Grunderwerbsteuer", color: "#f59e0b" },
  { key: "personalTax", label: "Einkommensteuer (Darlehen / Privat)", color: "#dc2626" },
];

/**
 * Computes cumulative taxes by tax type over the full projection period
 * for both the foundation path and the active private comparison path.
 *
 * @param {ReturnType<typeof calculateProjection>} result
 * @param {{
 *   compareType?: string,
 *   includeRealEstate?: boolean,
 *   churchTaxRate?: number,
 * }} [options]
 */
export function calculateTaxBreakdown(
  result,
  { compareType = "rental", includeRealEstate = false, churchTaxRate = 0 } = {},
) {
  const rows = result?.rows ?? [];
  const k = Math.max(0, churchTaxRate);
  const churchShare = k > 0 ? k / (1 + SOLZ_ON_KST + k) : 0;

  let erbersatzsteuer = 0;
  let kst = 0;
  let gewerbesteuer = 0;
  let foundationEtfTax = 0;
  let privateAbgeltungInFoundationPath = 0;
  let foundationPersonalTax = 0;
  let additionalGiftTax = 0;

  let privateAbgeltungTotal = 0;
  let privatePersonalTax = 0;

  const effectiveCompare =
    !includeRealEstate || compareType === "etfOnly"
      ? "etfOnly"
      : compareType === "selfUse"
        ? "selfUse"
        : "rental";

  for (const row of rows) {
    additionalGiftTax += row.additionalEndowmentGiftTax ?? 0;
    erbersatzsteuer += row.erbsInstallmentPaid ?? 0;
    kst += (row.guvKstAmount ?? 0) + (row.directShareDividendKst ?? 0);
    gewerbesteuer += (row.guvGewStAmount ?? 0) + (row.directShareDividendGewSt ?? 0);
    foundationEtfTax +=
      (row.foundationVorabTax ?? 0) +
      (row.foundationEtfDistributionTax ?? 0) +
      (row.foundationEtfSaleTax ?? 0) +
      (row.etfSaleTaxForPurchase ?? 0) +
      (row.guvMaintenanceEtfSaleTax ?? 0) +
      (row.distributionEtfSaleTax ?? 0);
    privateAbgeltungInFoundationPath +=
      (row.personVorabTax ?? 0) +
      (row.personEtfDistributionTax ?? 0) +
      (row.personEtfSaleTax ?? 0) +
      (row.distributionTax ?? 0);
    foundationPersonalTax += row.personGuvTax ?? 0;

    if (effectiveCompare === "etfOnly") {
      privateAbgeltungTotal +=
        (row.etfOnlyVorabTax ?? 0) +
        (row.etfOnlyEtfDistributionTax ?? 0) +
        (row.etfOnlyEtfSaleTax ?? 0);
    } else if (effectiveCompare === "selfUse") {
      privateAbgeltungTotal +=
        (row.selfUseVorabTax ?? 0) +
        (row.selfUseEtfDistributionTax ?? 0) +
        (row.selfUseEtfSaleTax ?? 0) +
        (row.selfUseMaintEtfSaleTax ?? 0);
    } else {
      privateAbgeltungTotal +=
        (row.compareVorabTax ?? 0) +
        (row.compareEtfDistributionTax ?? 0) +
        (row.compareEtfSaleTax ?? 0) +
        (row.compareMaintenanceEtfSaleTax ?? 0);
      privatePersonalTax += row.compareIncomeTax ?? 0;
    }
  }

  const foundationChurchTax = privateAbgeltungInFoundationPath * churchShare;
  const foundationCapitalGainsTax =
    foundationEtfTax + (privateAbgeltungInFoundationPath - foundationChurchTax);

  const privateChurchTax = privateAbgeltungTotal * churchShare;
  const privateCapitalGainsTax = privateAbgeltungTotal - privateChurchTax;

  const foundation = {
    giftTax: (result?.giftTax ?? 0) + additionalGiftTax,
    erbersatzsteuer,
    kst,
    gewerbesteuer,
    capitalGainsTax: foundationCapitalGainsTax,
    churchTax: foundationChurchTax,
    realEstateTax: result?.purchaseYear !== null ? (result?.realEstateTax ?? 0) : 0,
    personalTax: foundationPersonalTax,
  };

  const privateTotals = {
    giftTax: 0,
    erbersatzsteuer: 0,
    kst: 0,
    gewerbesteuer: 0,
    capitalGainsTax: privateCapitalGainsTax,
    churchTax: privateChurchTax,
    realEstateTax: effectiveCompare === "etfOnly" ? 0 : (result?.privateRealEstateTax ?? 0),
    personalTax: privatePersonalTax,
  };

  const foundationTotal = TAX_BREAKDOWN_ITEMS.reduce(
    (sum, item) => sum + foundation[item.key],
    0,
  );
  const privateTotal = TAX_BREAKDOWN_ITEMS.reduce(
    (sum, item) => sum + privateTotals[item.key],
    0,
  );

  return {
    items: TAX_BREAKDOWN_ITEMS,
    foundation,
    private: privateTotals,
    foundationTotal,
    privateTotal,
  };
}

/**
 * Computes cumulative structure costs (setup + annual admin) and cumulative
 * tax savings of the foundation path against the active private comparison path.
 *
 * @param {ReturnType<typeof calculateProjection>} result
 * @param {{
 *   compareType?: string,
 *   includeRealEstate?: boolean,
 * }} [options]
 */
export function calculateStructureCostVsTaxSavings(
  result,
  { compareType = "rental", includeRealEstate = false } = {},
) {
  const rows = result?.rows ?? [];
  const effectiveCompare =
    !includeRealEstate || compareType === "etfOnly"
      ? "etfOnly"
      : compareType === "selfUse"
        ? "selfUse"
        : "rental";

  let cumulativeStructureCost = result?.foundationSetupCost ?? 0;
  let cumulativeFoundationTax =
    (result?.giftTax ?? 0) +
    (result?.purchaseYear === 0 ? (result?.realEstateTax ?? 0) : 0);
  let cumulativePrivateTax =
    effectiveCompare === "etfOnly" ? 0 : (result?.privateRealEstateTax ?? 0);

  let paybackYear = null;
  const yearlyRows = [];

  for (const row of rows) {
    if (row.year === 0) {
      const cumulativeTaxSaving = cumulativePrivateTax - cumulativeFoundationTax;
      yearlyRows.push({
        year: 0,
        cumulativeStructureCost,
        cumulativeTaxSaving,
        netBenefit: cumulativeTaxSaving - cumulativeStructureCost,
      });
      continue;
    }

    cumulativeStructureCost += row.guvAdminCost ?? 0;
    const foundationYearTax =
      (row.additionalEndowmentGiftTax ?? 0) +
      (row.erbsInstallmentPaid ?? 0) +
      (row.guvKstAmount ?? 0) +
      (row.directShareDividendKst ?? 0) +
      (row.guvGewStAmount ?? 0) +
      (row.directShareDividendGewSt ?? 0) +
      (row.foundationVorabTax ?? 0) +
      (row.foundationEtfDistributionTax ?? 0) +
      (row.foundationEtfSaleTax ?? 0) +
      (row.etfSaleTaxForPurchase ?? 0) +
      (row.guvMaintenanceEtfSaleTax ?? 0) +
      (row.distributionEtfSaleTax ?? 0) +
      (row.personVorabTax ?? 0) +
      (row.personEtfDistributionTax ?? 0) +
      (row.personEtfSaleTax ?? 0) +
      (row.distributionTax ?? 0) +
      (row.personGuvTax ?? 0) +
      (row.propertyBoughtThisYear ? (result?.realEstateTax ?? 0) : 0);

    let privateYearTax = 0;
    if (effectiveCompare === "etfOnly") {
      privateYearTax =
        (row.etfOnlyVorabTax ?? 0) +
        (row.etfOnlyEtfDistributionTax ?? 0) +
        (row.etfOnlyEtfSaleTax ?? 0);
    } else if (effectiveCompare === "selfUse") {
      privateYearTax =
        (row.selfUseVorabTax ?? 0) +
        (row.selfUseEtfDistributionTax ?? 0) +
        (row.selfUseEtfSaleTax ?? 0) +
        (row.selfUseMaintEtfSaleTax ?? 0);
    } else {
      privateYearTax =
        (row.compareIncomeTax ?? 0) +
        (row.compareVorabTax ?? 0) +
        (row.compareEtfDistributionTax ?? 0) +
        (row.compareEtfSaleTax ?? 0) +
        (row.compareMaintenanceEtfSaleTax ?? 0);
    }

    cumulativeFoundationTax += foundationYearTax;
    cumulativePrivateTax += privateYearTax;
    const cumulativeTaxSaving = cumulativePrivateTax - cumulativeFoundationTax;
    const netBenefit = cumulativeTaxSaving - cumulativeStructureCost;

    if (paybackYear === null && cumulativeTaxSaving > cumulativeStructureCost) {
      paybackYear = row.year;
    }

    yearlyRows.push({
      year: row.year,
      cumulativeStructureCost,
      cumulativeTaxSaving,
      netBenefit,
    });
  }

  const last = yearlyRows[yearlyRows.length - 1] ?? {
    cumulativeStructureCost: 0,
    cumulativeTaxSaving: 0,
    netBenefit: 0,
  };
  const finalStructureCost = last.cumulativeStructureCost;
  const finalTaxSaving = last.cumulativeTaxSaving;
  const netBenefit = last.netBenefit;
  const returnOnCost = finalStructureCost > 0 ? netBenefit / finalStructureCost : null;

  return {
    rows: yearlyRows,
    finalStructureCost,
    finalTaxSaving,
    netBenefit,
    returnOnCost,
    paybackYear,
  };
}

/**
 * Searches for the arm's-length loan interest rate (in 0.1 percentage point steps)
 * within [minRate, maxRate] that maximizes total family wealth after tax.
 *
 * @param {Parameters<typeof calculateProjection>[0]} input
 * @param {{ minRate?: number, maxRate?: number, step?: number }} [options]
 */
export function findOptimalLoanInterestRate(
  input,
  { minRate = 0.02, maxRate = 0.06, step = 0.001 } = {},
) {
  const safeMin = Math.max(0, minRate);
  const safeMax = Math.max(safeMin, maxRate);
  const safeStep = Math.max(0.0001, step);
  const stepsCount = Math.round((safeMax - safeMin) / safeStep);

  const candidates = [];
  let bestRate = safeMin;
  let bestTotalWealth = -Infinity;

  for (let i = 0; i <= stepsCount; i += 1) {
    const rate = i === stepsCount ? safeMax : Number((safeMin + i * safeStep).toFixed(6));
    const sim = calculateProjection({
      ...input,
      loanInterestRate: rate,
      loanInterestSteps: [],
    });
    const lastRow = sim.rows[sim.rows.length - 1];
    const totalWealth = lastRow ? lastRow.foundationWealth + lastRow.personAssetPosition : 0;
    candidates.push({ rate, totalWealth });
    if (totalWealth > bestTotalWealth) {
      bestTotalWealth = totalWealth;
      bestRate = rate;
    }
  }

  return {
    bestRate,
    bestTotalWealth,
    candidates,
  };
}

/**
 * Compares final family wealth and private comparison wealth between
 * accumulating (distributionYield = 0) and distributing ETFs.
 *
 * @param {Parameters<typeof calculateProjection>[0]} input
 * @param {{ compareType?: string, includeRealEstate?: boolean }} [options]
 */
export function calculateDistributingVsAccumulatingComparison(
  input,
  { compareType = "rental", includeRealEstate = false } = {},
) {
  const accSim = calculateProjection({ ...input, etfDistributionYield: 0 });
  const distSim = calculateProjection(input);
  const accLast = accSim.rows[accSim.rows.length - 1];
  const distLast = distSim.rows[distSim.rows.length - 1];

  const getCompareWealth = (row) =>
    !row
      ? 0
      : !includeRealEstate || compareType === "etfOnly"
        ? row.etfOnlyWealth
        : compareType === "selfUse"
          ? row.selfUseWealth
          : row.compareWealth;

  const accFamilyWealth = accLast ? accLast.foundationWealth + accLast.personAssetPosition : 0;
  const distFamilyWealth = distLast ? distLast.foundationWealth + distLast.personAssetPosition : 0;
  const accCompareWealth = getCompareWealth(accLast);
  const distCompareWealth = getCompareWealth(distLast);

  return {
    accFamilyWealth,
    distFamilyWealth,
    familyWealthDifference: distFamilyWealth - accFamilyWealth,
    accCompareWealth,
    distCompareWealth,
    compareWealthDifference: distCompareWealth - accCompareWealth,
  };
}

/**
 * Computes wealth after property sale (net of capital gains tax / § 23 EStG)
 * for every year of the projection period and identifies the best sale year.
 *
 * @param {ReturnType<typeof calculateProjection>} result
 */
export function calculateBestPropertySaleYear(result) {
  const rows = result?.rows ?? [];
  const propertyValue = result?.propertyValue ?? 0;
  if (rows.length <= 1 || propertyValue <= 0) {
    return null;
  }

  const yearlySales = [];
  let bestFoundationYear = null;
  let bestPrivateYear = null;

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const exit = computePropertyExitComparison({
      salePrice: row.propertyMarketValue ?? propertyValue,
      foundationBookValue: row.buildingBookValue,
      privateBookValue: row.privateBookValue,
      exitYear: row.year,
      personalTaxRate: row.personalTaxRate,
    });
    const foundationWealthAfterSale =
      row.foundationWealth + row.personAssetPosition - exit.foundationCapitalGainsTax;
    const privateWealthAfterSale = row.compareWealth - exit.privateCapitalGainsTax;

    const entry = {
      year: row.year,
      foundationWealthAfterSale,
      privateWealthAfterSale,
      foundationSaleTax: exit.foundationCapitalGainsTax,
      privateSaleTax: exit.privateCapitalGainsTax,
      advantageAfterSale: foundationWealthAfterSale - privateWealthAfterSale,
      isPrivateTaxFree: exit.isPrivateTaxFree,
    };
    yearlySales.push(entry);

    if (!bestFoundationYear || foundationWealthAfterSale > bestFoundationYear.wealth) {
      bestFoundationYear = { year: row.year, wealth: foundationWealthAfterSale };
    }
    if (!bestPrivateYear || privateWealthAfterSale > bestPrivateYear.wealth) {
      bestPrivateYear = { year: row.year, wealth: privateWealthAfterSale };
    }
  }

  return {
    yearlySales,
    bestFoundationYear,
    bestPrivateYear,
  };
}

/**
 * Bisection goal-seek to find the minimum value of a parameter (initialCapital,
 * monthlyRent, or etfReturnRate) that achieves break-even in targetYear.
 *
 * @param {Parameters<typeof calculateProjection>[0]} input
 * @param {{
 *   targetYear: number,
 *   parameter?: "initialCapital" | "monthlyRent" | "etfReturnRate",
 *   compareType?: string,
 *   includeRealEstate?: boolean,
 *   minValue?: number,
 *   maxValue?: number,
 *   maxIterations?: number,
 * }} options
 */
export function findBreakEvenGoalSeek(
  input,
  {
    targetYear,
    parameter = "initialCapital",
    compareType = "rental",
    includeRealEstate = false,
    minValue,
    maxValue,
    maxIterations = 32,
  },
) {
  const defaultRanges = {
    initialCapital: [0, 10_000_000],
    monthlyRent: [0, 50_000],
    etfReturnRate: [0, 0.25],
  };
  const [defMin, defMax] = defaultRanges[parameter] ?? defaultRanges.initialCapital;
  let lo = minValue ?? defMin;
  let hi = maxValue ?? defMax;
  const clampedYear = Math.max(1, Math.min(Math.round(targetYear), input.projectionYears));

  const achievesBreakEven = (candidateValue) => {
    const sim = calculateProjection({
      ...input,
      [parameter]: candidateValue,
    });
    const row = sim.rows[clampedYear];
    if (!row) return false;
    const compareWealth =
      !includeRealEstate || compareType === "etfOnly"
        ? row.etfOnlyWealth
        : compareType === "selfUse"
          ? row.selfUseWealth
          : row.compareWealth;
    return row.foundationWealth + row.personAssetPosition >= compareWealth;
  };

  if (achievesBreakEven(lo)) {
    return { found: true, value: lo, targetYear: clampedYear, parameter };
  }
  if (!achievesBreakEven(hi)) {
    return { found: false, value: null, targetYear: clampedYear, parameter };
  }

  for (let i = 0; i < maxIterations; i += 1) {
    const mid = (lo + hi) / 2;
    if (achievesBreakEven(mid)) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  return { found: true, value: hi, targetYear: clampedYear, parameter };
}

/**
 * Compares final family wealth and total ETF fund costs (TER) between
 * the current etfCostRatio and a comparisonCostRatio.
 *
 * @param {Parameters<typeof calculateProjection>[0]} input
 * @param {{ comparisonCostRatio?: number, compareType?: string, includeRealEstate?: boolean }} [options]
 */
export function calculateEtfCostComparison(
  input,
  { comparisonCostRatio = 0.002, compareType = "rental", includeRealEstate = false } = {},
) {
  const baseSim = calculateProjection(input);
  const compSim = calculateProjection({
    ...input,
    etfCostRatio: Math.max(0, comparisonCostRatio),
  });

  const sumFamilyCosts = (rows) =>
    rows.reduce((sum, r) => sum + (r.foundationEtfCostPaid ?? 0) + (r.personEtfCostPaid ?? 0), 0);
  const sumCompareCosts = (rows) =>
    rows.reduce((sum, r) => {
      if (!includeRealEstate || compareType === "etfOnly") {
        return sum + (r.etfOnlyEtfCostPaid ?? 0);
      }
      if (compareType === "selfUse") {
        return sum + (r.selfUseEtfCostPaid ?? 0);
      }
      return sum + (r.compareEtfCostPaid ?? 0);
    }, 0);

  const baseLast = baseSim.rows[baseSim.rows.length - 1];
  const compLast = compSim.rows[compSim.rows.length - 1];

  const baseFamilyWealth = baseLast ? baseLast.foundationWealth + baseLast.personAssetPosition : 0;
  const comparisonFamilyWealth = compLast
    ? compLast.foundationWealth + compLast.personAssetPosition
    : 0;

  const baseTotalCost = sumFamilyCosts(baseSim.rows);
  const comparisonTotalCost = sumFamilyCosts(compSim.rows);

  return {
    baseCostRatio: input.etfCostRatio ?? 0,
    comparisonCostRatio: Math.max(0, comparisonCostRatio),
    baseTotalCost,
    comparisonTotalCost,
    costDifference: comparisonTotalCost - baseTotalCost,
    baseFamilyWealth,
    comparisonFamilyWealth,
    familyWealthDifference: comparisonFamilyWealth - baseFamilyWealth,
    baseCompareCost: sumCompareCosts(baseSim.rows),
    comparisonCompareCost: sumCompareCosts(compSim.rows),
  };
}

/**
 * Berechnet den Break-Even-Zeitpunkt einer Umschuldung (Vorfälligkeitsentschädigung vs. Zinsersparnis).
 *
 * @param {object} params
 * @param {number} params.remainingPrincipal Restschuld in Euro
 * @param {number} params.currentRate Aktueller Zinssatz (Dezimalwert, z. B. 0.045)
 * @param {number} params.newRate Neuer Zinssatz (Dezimalwert, z. B. 0.03)
 * @param {number} params.remainingYears Restlaufzeit in Jahren
 * @param {number} params.prepaymentPenalty Vorfälligkeitsentschädigung in Euro
 */
export function calculateRefinancingBreakEven({
  remainingPrincipal,
  currentRate,
  newRate,
  remainingYears,
  prepaymentPenalty,
}) {
  const principal = Math.max(0, Number(remainingPrincipal) || 0);
  const oldR = Math.max(0, Number(currentRate) || 0);
  const newR = Math.max(0, Number(newRate) || 0);
  const years = Math.max(0, Math.round(Number(remainingYears) || 0));
  const penalty = Math.max(0, Number(prepaymentPenalty) || 0);

  if (principal <= 0 || years <= 0 || newR >= oldR) {
    return {
      paysBack: false,
      paybackYear: null,
      totalCurrentInterest: 0,
      totalNewInterest: 0,
      interestSavings: 0,
      netSavings: -penalty,
      currentAnnualPayment: 0,
      newAnnualPayment: 0,
      schedule: [],
    };
  }

  const calcAnnuity = (r, n, p) => (r > 0 ? (p * r) / (1 - Math.pow(1 + r, -n)) : p / n);
  const pmtOld = calcAnnuity(oldR, years, principal);
  const pmtNew = calcAnnuity(newR, years, principal);

  let balOld = principal;
  let balNew = principal;
  let totalCurrentInterest = 0;
  let totalNewInterest = 0;
  let paybackYear = null;
  const schedule = [];

  for (let y = 1; y <= years; y += 1) {
    const oldInt = balOld * oldR;
    const oldPrinc = Math.min(balOld, Math.max(0, pmtOld - oldInt));
    balOld = Math.max(0, balOld - oldPrinc);

    const newInt = balNew * newR;
    const newPrinc = Math.min(balNew, Math.max(0, pmtNew - newInt));
    balNew = Math.max(0, balNew - newPrinc);

    totalCurrentInterest += oldInt;
    totalNewInterest += newInt;
    const cumulativeSavings = totalCurrentInterest - totalNewInterest;
    const netSavingsAtYear = cumulativeSavings - penalty;
    if (paybackYear === null && netSavingsAtYear >= 0) {
      paybackYear = y;
    }
    schedule.push({
      year: y,
      currentInterest: oldInt,
      newInterest: newInt,
      cumulativeSavings,
      netSavings: netSavingsAtYear,
    });
  }

  const interestSavings = totalCurrentInterest - totalNewInterest;
  return {
    paysBack: paybackYear !== null,
    paybackYear,
    totalCurrentInterest,
    totalNewInterest,
    interestSavings,
    netSavings: interestSavings - penalty,
    currentAnnualPayment: pmtOld,
    newAnnualPayment: pmtNew,
    schedule,
  };
}

/**
 * Vergleicht bis zu 4 Standorte hinsichtlich Gewerbesteuer-Hebesatz und Grunderwerbsteuer.
 *
 * @param {object} input Validierter Projektions-Input
 * @param {Array<{label?: string, gewStMultiplier?: number, bundeslandName?: string, propertyTransferTaxRate?: number}>} locations
 * @param {object} [options]
 * @param {string} [options.compareType]
 * @param {boolean} [options.includeRealEstate]
 */
export function calculateLocationComparison(
  input,
  locations = [],
  { compareType = "etf", includeRealEstate = true } = {},
) {
  const limitedLocations = Array.isArray(locations) ? locations.slice(0, 4) : [];
  const rows = limitedLocations.map((loc, index) => {
    const bl = loc?.bundeslandName
      ? BUNDESLAENDER.find((b) => b.name === loc.bundeslandName)
      : null;
    const propertyTransferTaxRate =
      typeof loc?.propertyTransferTaxRate === "number" && Number.isFinite(loc.propertyTransferTaxRate)
        ? Math.max(0, loc.propertyTransferTaxRate)
        : ((bl ? bl.rate / 100 : undefined) ?? input.realEstateTaxRate ?? 0.05);
    const gewStMultiplier =
      typeof loc?.gewStMultiplier === "number" && Number.isFinite(loc.gewStMultiplier)
        ? Math.max(0, loc.gewStMultiplier)
        : ((input.gewerbesteuerRate ?? 0.14) / 0.035);

    const sim = calculateProjection({
      ...input,
      gewerbesteuerRate: 0.035 * gewStMultiplier,
      realEstateTaxRate: propertyTransferTaxRate,
    });
    const last = sim.rows[sim.rows.length - 1] ?? null;
    const foundationWealth = last?.foundationWealth ?? 0;
    const personWealth = last?.personAssetPosition ?? 0;
    const familyWealth = foundationWealth + personWealth;
    const compareWealth =
      compareType === "etf" || !includeRealEstate
        ? (last?.compareEtfWealth ?? 0)
        : (last?.compareDirectWealth ?? 0);

    return {
      label: loc?.label?.trim() || `Standort ${index + 1}`,
      bundeslandName: loc?.bundeslandName || bl?.name || "",
      gewStMultiplier,
      propertyTransferTaxRate,
      foundationWealth,
      personWealth,
      familyWealth,
      compareWealth,
      wealthAdvantage: familyWealth - compareWealth,
    };
  });

  const bestLocation =
    rows.length > 0
      ? rows.reduce((best, item) => (item.familyWealth > best.familyWealth ? item : best), rows[0])
      : null;

  return { rows, bestLocation };
}

/**
 * Analysiert den Effekt erhöhter Destinatärsausschüttungen vor jedem 30-Jahres-Erbersatzsteuer-Stichtag.
 *
 * @param {object} input Validierter Projektions-Input
 * @param {object} [options]
 * @param {number} [options.extraDistributionPerYear] Zusätzliche jährliche Ausschüttung vor dem Stichtag
 * @param {number} [options.windowYears] Anzahl Jahre vor dem Stichtag
 */
export function calculateErbersatzTimingAnalysis(
  input,
  { extraDistributionPerYear = 0, windowYears = 5 } = {},
) {
  const extra = Math.max(0, Number(extraDistributionPerYear) || 0);
  const windowYrs = Math.max(1, Math.min(ERBERSATZ_CYCLE_YEARS - 1, Math.round(Number(windowYears) || 5)));

  const baseSim = calculateProjection({ ...input, erbersatzTimingBoost: null });
  const boostSim = calculateProjection({
    ...input,
    erbersatzTimingBoost: extra > 0 ? { extraDistribution: extra, windowYears: windowYrs } : null,
  });

  const sumBy = (rows, key) => rows.reduce((acc, r) => acc + (r[key] || 0), 0);
  const baseErbersatz = sumBy(baseSim.rows, "erbsTriggeredAmount");
  const boostErbersatz = sumBy(boostSim.rows, "erbsTriggeredAmount");
  const baseDistributionTax = sumBy(baseSim.rows, "distributionTax");
  const boostDistributionTax = sumBy(boostSim.rows, "distributionTax");

  const baseLast = baseSim.rows[baseSim.rows.length - 1] ?? null;
  const boostLast = boostSim.rows[boostSim.rows.length - 1] ?? null;
  const baseFamilyWealth = (baseLast?.foundationWealth ?? 0) + (baseLast?.personAssetPosition ?? 0);
  const boostFamilyWealth = (boostLast?.foundationWealth ?? 0) + (boostLast?.personAssetPosition ?? 0);

  return {
    extraDistributionPerYear: extra,
    windowYears: windowYrs,
    baseErbersatz,
    boostErbersatz,
    erbersatzSavings: baseErbersatz - boostErbersatz,
    baseDistributionTax,
    boostDistributionTax,
    additionalDistributionTax: boostDistributionTax - baseDistributionTax,
    baseFamilyWealth,
    boostFamilyWealth,
    netFamilyAdvantage: boostFamilyWealth - baseFamilyWealth,
  };
}

/**
 * Vergleicht die Aufteilung des Kapitals in Stifterdarlehen vs. Zustiftung (0 % bis 100 % in 10-%-Schritten).
 *
 * @param {object} input Validierter Projektions-Input
 * @param {object} [options]
 * @param {number} [options.totalCapital] Gesamtkapital (Standard: initialCapital + loanAmount)
 */
export function calculateLoanToEndowmentRatioAnalysis(input, { totalCapital } = {}) {
  const capital = Math.max(
    0,
    typeof totalCapital === "number" && Number.isFinite(totalCapital)
      ? totalCapital
      : (input.initialCapital || 0) + (input.loanAmount || 0),
  );

  const entries = [];
  for (let ratioPct = 0; ratioPct <= 100; ratioPct += 10) {
    const loanAmount = capital * (ratioPct / 100);
    const initialCapital = capital - loanAmount;
    const sim = calculateProjection({
      ...input,
      initialCapital,
      loanAmount,
    });
    const last = sim.rows[sim.rows.length - 1] ?? null;
    const giftTax = sim.giftTax ?? 0;
    const foundationWealth = last?.foundationWealth ?? 0;
    const personWealth = last?.personAssetPosition ?? 0;
    const totalFamilyWealth = foundationWealth + personWealth;
    entries.push({
      loanRatioPct: ratioPct,
      loanAmount,
      endowmentAmount: initialCapital,
      giftTax,
      foundationWealth,
      personWealth,
      totalFamilyWealth,
    });
  }

  const bestEntry = entries.reduce(
    (best, item) => (item.totalFamilyWealth > best.totalFamilyWealth ? item : best),
    entries[0],
  );

  return {
    totalCapital: capital,
    entries,
    bestEntry,
  };
}

/**
 * Summiert die einzelnen Gründungs- und laufenden Verwaltungskosten inkl. Anteil und Kosteninflation.
 *
 * @param {object} params
 * @param {number} [params.notary] Notarkosten (einmalig)
 * @param {number} [params.supervisoryAuthority] Stiftungsaufsicht / Anerkennung (einmalig)
 * @param {number} [params.taxAdviser] Steuerberater p.a.
 * @param {number} [params.annualAccounts] Jahresabschluss p.a.
 * @param {number} [params.bankFees] Bankgebühren p.a.
 * @param {number} [params.costInflationRate] Jährliche Kosteninflation (Dezimal)
 * @param {number} [params.years] Betrachtungszeitraum in Jahren
 */
export function calculateCostDetailsBreakdown({
  notary = 0,
  supervisoryAuthority = 0,
  taxAdviser = 0,
  annualAccounts = 0,
  bankFees = 0,
  costInflationRate = 0,
  years = 10,
}) {
  const safeNotary = Math.max(0, Number(notary) || 0);
  const safeSupervisory = Math.max(0, Number(supervisoryAuthority) || 0);
  const safeTaxAdviser = Math.max(0, Number(taxAdviser) || 0);
  const safeAnnualAccounts = Math.max(0, Number(annualAccounts) || 0);
  const safeBankFees = Math.max(0, Number(bankFees) || 0);
  const safeInfl = Math.max(0, Number(costInflationRate) || 0);
  const safeYears = Math.max(1, Math.round(Number(years) || 10));

  const setupTotal = safeNotary + safeSupervisory;
  const annualBaseTotal = safeTaxAdviser + safeAnnualAccounts + safeBankFees;

  let multiYearAdminTotal = 0;
  for (let y = 1; y <= safeYears; y += 1) {
    multiYearAdminTotal += annualBaseTotal * Math.pow(1 + safeInfl, y - 1);
  }
  const grandTotal = setupTotal + multiYearAdminTotal;

  const items = [
    { key: "notary", label: "Notar (Gründung)", amount: safeNotary, type: "setup" },
    {
      key: "supervisoryAuthority",
      label: "Stiftungsaufsicht (Gründung)",
      amount: safeSupervisory,
      type: "setup",
    },
    { key: "taxAdviser", label: "Steuerberater p.a.", amount: safeTaxAdviser, type: "annual" },
    {
      key: "annualAccounts",
      label: "Jahresabschluss p.a.",
      amount: safeAnnualAccounts,
      type: "annual",
    },
    { key: "bankFees", label: "Bankgebühren p.a.", amount: safeBankFees, type: "annual" },
  ].map((item) => {
    const groupTotal = item.type === "setup" ? setupTotal : annualBaseTotal;
    return {
      ...item,
      shareOfGroup: groupTotal > 0 ? item.amount / groupTotal : 0,
    };
  });

  return {
    setupTotal,
    annualBaseTotal,
    multiYearAdminTotal,
    grandTotal,
    items,
  };
}

/**
 * Analysiert den Liquiditätspuffer (in Kostenmonaten), die versteuerte Verzinsung und den entgangenen ETF-Ertrag.
 *
 * @param {object} input Validierter Projektions-Input
 * @param {object} [options]
 * @param {number} [options.cashReserveMonths] Anzahl Monate laufender Kosten als Reserve
 * @param {number} [options.cashReserveInterestRate] Zinssatz der Liquiditätsreserve (Dezimal)
 */
export function calculateCashReserveAnalysis(
  input,
  { cashReserveMonths = 6, cashReserveInterestRate = 0.02 } = {},
) {
  const months = Math.max(0, Number(cashReserveMonths) || 0);
  const interestRate = Math.max(0, Number(cashReserveInterestRate) || 0);

  const baseSim = calculateProjection({ ...input, cashReserveMonths: 0, cashReserveInterestRate: 0 });
  const reserveSim = calculateProjection({
    ...input,
    cashReserveMonths: months,
    cashReserveInterestRate: interestRate,
  });

  const annualCostBase = (input.annualAdminCost || 0) + (input.annualRunningPropertyCost || 0);
  const reserveAmount = annualCostBase * (months / 12);
  const annualGrossInterest = reserveAmount * interestRate;
  const annualInterestTax = annualGrossInterest * KST_COMBINED_RATE;
  const annualNetInterest = annualGrossInterest - annualInterestTax;

  const baseLast = baseSim.rows[baseSim.rows.length - 1] ?? null;
  const reserveLast = reserveSim.rows[reserveSim.rows.length - 1] ?? null;
  const baseFamilyWealth = (baseLast?.foundationWealth ?? 0) + (baseLast?.personAssetPosition ?? 0);
  const reserveFamilyWealth =
    (reserveLast?.foundationWealth ?? 0) + (reserveLast?.personAssetPosition ?? 0);

  return {
    cashReserveMonths: months,
    cashReserveInterestRate: interestRate,
    reserveAmount,
    annualGrossInterest,
    annualInterestTax,
    annualNetInterest,
    baseFamilyWealth,
    reserveFamilyWealth,
    lostReturnVsEtf: Math.max(0, baseFamilyWealth - reserveFamilyWealth),
  };
}

/**
 * Analysiert eine Photovoltaikanlage auf der Immobilie (§ 3 Nr. 72 EStG: steuerfrei bis 30 kWp).
 *
 * @param {object} params
 * @param {number} [params.cost] Anschaffungskosten (€)
 * @param {number} [params.annualYield] Jährlicher Ertrag (€)
 * @param {number} [params.usefulLifeYears] Nutzungsdauer in Jahren
 * @param {number} [params.capacityKwp] Nennleistung in kWp
 * @param {number} [params.taxRate] Steuersatz bei Überschreitung (Standard: KSt + SolZ)
 */
export function calculateSolarSystemAnalysis({
  cost = 0,
  annualYield = 0,
  usefulLifeYears = 20,
  capacityKwp = 10,
  taxRate = KST_COMBINED_RATE,
}) {
  const safeCost = Math.max(0, Number(cost) || 0);
  const safeYield = Math.max(0, Number(annualYield) || 0);
  const safeLife = Math.max(1, Math.round(Number(usefulLifeYears) || 20));
  const safeKwp = Math.max(0, Number(capacityKwp) || 0);
  const safeTaxRate = Math.max(0, Number(taxRate) || 0);

  const isTaxFree = safeKwp <= 30;
  const warning = isTaxFree
    ? null
    : "Leistung über 30 kWp: Steuerbefreiung nach § 3 Nr. 72 EStG wird überschritten.";

  const annualDepreciation = safeCost / safeLife;
  const taxableYield = isTaxFree ? 0 : Math.max(0, safeYield - annualDepreciation);
  const annualTax = taxableYield * safeTaxRate;
  const annualNetYield = safeYield - annualTax;
  const totalNetProfit = annualNetYield * safeLife - safeCost;

  return {
    cost: safeCost,
    annualYield: safeYield,
    usefulLifeYears: safeLife,
    capacityKwp: safeKwp,
    isTaxFree,
    warning,
    annualDepreciation,
    annualTax,
    annualNetYield,
    totalNetProfit,
  };
}

/**
 * Berechnet die Denkmal-AfA nach § 7i EStG (9 % für Jahre 1–8, 7 % für Jahre 9–12).
 *
 * @param {object} params
 * @param {number} params.modernizationCost Begünstigte Sanierungskosten (€)
 * @param {number} params.year Besitzjahr (>= 1)
 * @returns {number}
 */
export function calculateListedBuildingAfa7i({ modernizationCost = 0, year = 1 }) {
  const safeCost = Math.max(0, Number(modernizationCost) || 0);
  const safeYear = Math.round(Number(year) || 0);
  if (safeCost <= 0 || safeYear < 1 || safeYear > 12) {
    return 0;
  }
  return safeYear <= 8 ? safeCost * 0.09 : safeCost * 0.07;
}

export const DEFAULT_RESULT = calculateProjection({
  ...createProjectionInput(
    validateFormValues(getEffectiveFormValues(DEFAULT_FORM_VALUES, false), false).input,
    getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
    false,
    validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS).parsedSteps,
    true,
    false,
    false,
    false,
    [],
    false,
    false,
  ),
});
