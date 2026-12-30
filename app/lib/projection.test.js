import { describe, expect, it } from "vitest";
import { metadata, viewport } from "../layout";
import {
  DEFAULT_FORM_VALUES,
  DEFAULT_PERSONAL_TAX_STEPS,
  DEFAULT_RELATIONSHIP_ID,
  FIELD_DEFINITIONS,
  FOUNDATION_PRESETS,
  TAX_BREAKDOWN_ITEMS,
  adjustForInflation,
  applyEtfYear,
  calculateAbgeltungsteuerWithChurchTax,
  calculateBestPropertySaleYear,
  calculateBreakEvenYear,
  calculateBusinessAssetRelief,
  calculateCashReserveAnalysis,
  calculateCostDetailsBreakdown,
  calculateDirectShareTaxes,
  calculateDistributingVsAccumulatingComparison,
  calculateEffectiveDestinatarTaxRate,
  calculateErbersatzTimingAnalysis,
  calculateEtfCostComparison,
  calculateGiftTaxByBrackets,
  calculateGiftTaxWith10YearAggregation,
  calculateListedBuildingAfa7i,
  calculateLoanToEndowmentRatioAnalysis,
  calculateLocationComparison,
  calculateOptimalDistributionSplit,
  calculateProjection,
  calculateRefinancingBreakEven,
  calculateSensitivityMatrix2D,
  calculateSolarSystemAnalysis,
  calculateSonderAfa7b,
  calculateStructureCostVsTaxSavings,
  calculateTaxBreakdown,
  calculateUsufructValue,
  calculateYearlyRent,
  computeEtfSaleTaxData,
  computePartialEtfSale,
  createProjectionInput,
  findBreakEvenGoalSeek,
  findOptimalLoanInterestRate,
  getEffectiveFormValues,
  getRelationshipOption,
  parseQueryParams,
  suggest10YearEndowmentPlan,
  validateFormValues,
  validateLoanInterestSteps,
  validateMaintenanceEvents,
  validatePersonalTaxSteps,
} from "./projection";

describe("calculateGiftTaxByBrackets", () => {
  it("returns 0 for zero or negative taxable amount", () => {
    expect(calculateGiftTaxByBrackets(0, "I")).toBe(0);
    expect(calculateGiftTaxByBrackets(-1000, "I")).toBe(0);
    expect(calculateGiftTaxByBrackets(-50_000, "II")).toBe(0);
  });

  it("applies lowest bracket rate for amounts within first bracket (class I)", () => {
    // 50,000 € ≤ 75,000 € → 7 %
    expect(calculateGiftTaxByBrackets(50_000, "I")).toBeCloseTo(3_500, 2);
  });

  it("applies correct rate for amounts within second bracket (class I)", () => {
    // 200,000 € in 11 %-Stufe (75,000–300,000 €); Härteklausel greift nicht
    // Grenzwert vorige Stufe: 75,000 × 7 % = 5,250 €
    // Steuer: 200,000 × 11 % = 22,000 €
    // Mehrbetrag: 22,000 − 5,250 = 16,750 €; 50 % des Überschusses: 0.5 × 125,000 = 62,500 € → kein Cap
    expect(calculateGiftTaxByBrackets(200_000, "I")).toBeCloseTo(22_000, 2);
  });

  it("applies § 19 Abs. 3 ErbStG hardship clause at bracket boundary (class I)", () => {
    // 76,000 € liegt knapp über der 75,000 €-Grenze
    // Reguläre Steuer: 76,000 × 11 % = 8,360 €
    // Steuer in vorletzter Stufe: 75,000 × 7 % = 5,250 €
    // Mehrbetrag: 8,360 − 5,250 = 3,110 €; 50 % des Überschusses: 0.5 × 1,000 = 500 € → Cap greift!
    // Härtebetrag: 5,250 + 500 = 5,750 €
    expect(calculateGiftTaxByBrackets(76_000, "I")).toBeCloseTo(5_750, 2);
  });

  it("applies correct flat rate for class III within first bracket", () => {
    // 1,000,000 € ≤ 6,000,000 € → 30 %
    expect(calculateGiftTaxByBrackets(1_000_000, "III")).toBeCloseTo(300_000, 2);
  });

  it("applies higher rate for class III above 6,000,000 € boundary", () => {
    // 6,000,001 € → 50 %; Härteklausel: 6,000,000 × 30 % = 1,800,000 €; excess = 1 €; cap = 0.5 €
    // 6,000,001 × 50 % = 3,000,000.50 €; Mehrbetrag = 1,200,000.50 € >> 0.5 € → Cap greift
    expect(calculateGiftTaxByBrackets(6_000_001, "III")).toBeCloseTo(1_800_000.5, 1);
  });

  it("applies class II rates correctly", () => {
    // 400,000 € in Steuerklasse II → Stufe 300,000–600,000 €: 25 %
    // Grenzwert vorige Stufe: 300,000 × 20 % = 60,000 €
    // Steuer: 400,000 × 25 % = 100,000 €; Mehrbetrag: 40,000 €; 50 % Überschuss: 0.5 × 100,000 = 50,000 → kein Cap
    expect(calculateGiftTaxByBrackets(400_000, "II")).toBeCloseTo(100_000, 2);
  });
});

describe("computePartialEtfSale", () => {
  it("returns zero sale for non-positive inputs", () => {
    expect(
      computePartialEtfSale(1000, 0, 0, 0, 0.25, 0.3),
    ).toEqual({ fraction: 0, grossSale: 0, saleTax: 0, netProceeds: 0 });
  });

  it("calculates proportional partial sale", () => {
    const result = computePartialEtfSale(5000, 10000, 8000, 100, 0.25, 0.3);
    expect(result.fraction).toBeGreaterThan(0);
    expect(result.fraction).toBeLessThanOrEqual(1);
    expect(result.grossSale).toBeGreaterThan(0);
    expect(result.netProceeds).toBeGreaterThan(0);
    expect(result.saleTax).toBeGreaterThanOrEqual(0);
  });
});

describe("applyEtfYear", () => {
  it("invests positive cash and applies return/tax", () => {
    const result = applyEtfYear({
      cash: 10000,
      etfBalance: 0,
      etfContributions: 0,
      etfTaxedGains: 0,
      returnRate: 0.05,
      basisInterestRate: 0.025,
      taxRate: 0.25,
      partialExemptionRate: 0.3,
      saverAllowance: 0,
    });

    expect(result.cashAfterInvestment).toBe(0);
    expect(result.etfBalanceAfterTax).toBeGreaterThan(10000);
    // No Vorabpauschale when etfBalance at start of year is 0 (all cash is new investment)
    expect(result.vorabTax).toBe(0);
    expect(result.etfLiquidationValue).toBeGreaterThan(0);
  });

  it("caps taxable Vorabpauschale at statutory base yield", () => {
    // etfBalance = 10000 (start of year), cash = 0 (no new investment)
    // baseYield = 10000 × 0.02 × 0.7 = 140; grossReturn = 10000 × 0.05 = 500
    // taxableVorab = min(500, 140) × (1 - 0.3) = 98; vorabTax = 98 × 0.25 = 24.5
    const result = applyEtfYear({
      cash: 0,
      etfBalance: 10000,
      etfContributions: 10000,
      etfTaxedGains: 0,
      returnRate: 0.05,
      basisInterestRate: 0.02,
      taxRate: 0.25,
      partialExemptionRate: 0.3,
      saverAllowance: 0,
    });

    expect(result.vorabTax).toBeCloseTo(24.5, 2);
    expect(result.vorabTaxableGain).toBeCloseTo(98, 2);
  });

  it("keeps Vorabpauschale capped by actual value increase", () => {
    // etfBalance = 10000 (start of year), cash = 0 (no new investment)
    // baseYield = 10000 × 0.05 × 0.7 = 350; grossReturn = 10000 × 0.01 = 100
    // taxableVorab = min(100, 350) × (1 - 0.3) = 70; vorabTax = 70 × 0.25 = 17.5
    const result = applyEtfYear({
      cash: 0,
      etfBalance: 10000,
      etfContributions: 10000,
      etfTaxedGains: 0,
      returnRate: 0.01,
      basisInterestRate: 0.05,
      taxRate: 0.25,
      partialExemptionRate: 0.3,
      saverAllowance: 0,
    });

    expect(result.vorabTax).toBeCloseTo(17.5, 2);
    expect(result.vorabTaxableGain).toBeCloseTo(70, 2);
  });
});

describe("calculateProjection", () => {
  it("produces timeline rows from validated defaults", () => {
    const validation = validateFormValues(getEffectiveFormValues(DEFAULT_FORM_VALUES, false), false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    if (!validation.input || !taxValidation.parsedSteps) {
      throw new Error("default inputs must be valid");
    }
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
      false,
      false,
      false,
      [],
      false,
    );

    const result = calculateProjection(input);
    expect(result.rows.length).toBe(input.projectionYears + 1);
    expect(result.rows[0].year).toBe(0);
    expect(result.rows.at(-1)?.year).toBe(input.projectionYears);
  });

  it("deducts one-time foundation setup costs at year 0", () => {
    const baseValues = {
      ...DEFAULT_FORM_VALUES,
      foundationSetupCost: "0",
    };
    const withCostValues = {
      ...DEFAULT_FORM_VALUES,
      foundationSetupCost: "12000",
    };

    const baseValidation = validateFormValues(getEffectiveFormValues(baseValues, false), false);
    const withCostValidation = validateFormValues(getEffectiveFormValues(withCostValues, false), false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    if (!baseValidation.input || !withCostValidation.input || !taxValidation.parsedSteps) {
      throw new Error("inputs must be valid");
    }

    const baseResult = calculateProjection(
      createProjectionInput(
        baseValidation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        false,
      ),
    );
    const withCostResult = calculateProjection(
      createProjectionInput(
        withCostValidation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        false,
      ),
    );

    expect(withCostResult.foundationSetupCost).toBe(12000);
    expect(withCostResult.initialCash).toBeCloseTo(baseResult.initialCash - 12000, 2);
    expect(withCostResult.rows[0].taxableResult).toBeCloseTo(baseResult.rows[0].taxableResult - 12000, 2);
  });
});

describe("calculateProjection – Destinatärszahlungen", () => {
  function makeInput(overrides = {}) {
    const formValues = { ...DEFAULT_FORM_VALUES, ...overrides };
    const validation = validateFormValues(
      getEffectiveFormValues(formValues, false, true),
      false,
    );
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    if (!validation.input || !taxValidation.parsedSteps) {
      throw new Error("inputs must be valid");
    }
    return createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
    );
  }

  it("zero distribution (default) results in no distribution fields", () => {
    const input = makeInput({ annualDistribution: "0" });
    const result = calculateProjection(input);
    for (const row of result.rows.slice(1)) {
      expect(row.distributionGross).toBe(0);
      expect(row.distributionTax).toBe(0);
      expect(row.distributionNet).toBe(0);
    }
  });

  it("gross/net distribution computed correctly with saver allowance", () => {
    // 2 Destinatäre, je 6.000 € Brutto → gesamt 12.000 €
    // Sparerpauschbetrag 1.000 € je Person → steuerpflichtiger Anteil je 5.000 €
    // Steuer: 5.000 × 26,375 % = 1.318,75 € × 2 = 2.637,50 €
    // Netto: 12.000 − 2.637,50 = 9.362,50 €
    const input = makeInput({
      annualDistribution: "12000",
      destinatarCount: "2",
      destinatarTaxRate: "26.375",
      destinatarSaverAllowance: "1000",
    });
    const result = calculateProjection(input);
    const row1 = result.rows[1];
    expect(row1.distributionGross).toBeCloseTo(12_000, 2);
    expect(row1.distributionTax).toBeCloseTo(2_637.5, 2);
    expect(row1.distributionNet).toBeCloseTo(9_362.5, 2);
  });

  it("gross/net distribution without saver allowance (allowance = 0)", () => {
    // 1 Destinatär, 10.000 € Brutto, kein Freibetrag, 26,375 % Steuer
    // Netto: 10.000 × (1 − 0,26375) = 7.362,50 €
    const input = makeInput({
      annualDistribution: "10000",
      destinatarCount: "1",
      destinatarTaxRate: "26.375",
      destinatarSaverAllowance: "0",
    });
    const result = calculateProjection(input);
    const row1 = result.rows[1];
    expect(row1.distributionGross).toBeCloseTo(10_000, 2);
    expect(row1.distributionTax).toBeCloseTo(2_637.5, 2);
    expect(row1.distributionNet).toBeCloseTo(7_362.5, 2);
  });

  it("foundation wealth decreases by gross distribution each year", () => {
    const baseInput = makeInput({ annualDistribution: "0" });
    const distInput = makeInput({
      annualDistribution: "5000",
      destinatarCount: "1",
      destinatarTaxRate: "0",
      destinatarSaverAllowance: "0",
    });
    const baseResult = calculateProjection(baseInput);
    const distResult = calculateProjection(distInput);
    const lastBase = baseResult.rows[baseResult.rows.length - 1];
    const lastDist = distResult.rows[distResult.rows.length - 1];
    expect(lastDist.foundationWealth).toBeLessThan(lastBase.foundationWealth);
  });
});

describe("bullet loan – income tax deferral", () => {
  // Overrides ensuring immediate property ownership (initialCash >= 0):
  // initialCash = 500 000 - 0 - 0 + 300 000 - 200 000 - 0 = 600 000 > 0
  const baseOverrides = {
    initialCapital: "500000",
    foundationSetupCost: "0",
    loanAmount: "300000",
    buildingValue: "200000",
    landValue: "0",
    realEstateTaxRate: "0",
    loanInterestRate: "5",   // 5 % p.a. → 15 000 € interest per year on 300 000 €
    loanTermYears: "3",
    projectionYears: "5",
    saverAllowance: "0",     // disable saver allowance for simpler tax arithmetic
  };

  function buildBulletInput(overrides = {}) {
    const values = { ...DEFAULT_FORM_VALUES, ...baseOverrides, ...overrides };
    const validation = validateFormValues(getEffectiveFormValues(values, true), true);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    if (!validation.input || !taxValidation.parsedSteps) {
      throw new Error("inputs must be valid");
    }
    return createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
      true,  // bulletLoan
    );
  }

  it("no income tax on interest during the loan term (years 1 to T-1)", () => {
    const input = buildBulletInput();
    const result = calculateProjection(input);

    // Years 1 and 2 are within the term (loanTermYears = 3); no tax should be charged.
    expect(result.rows[1].personGuvTax).toBe(0);
    expect(result.rows[2].personGuvTax).toBe(0);
  });

  it("lender receives full gross interest in non-repayment years", () => {
    // loanAmount = 300 000, rate = 5 % → annualInterest = 15 000
    const input = buildBulletInput();
    const result = calculateProjection(input);

    expect(result.rows[1].personGuvInterest).toBeCloseTo(15000, 2);
    // personGuvResult = interest - tax = 15 000 - 0 = 15 000
    expect(result.rows[1].personGuvResult).toBeCloseTo(15000, 2);
  });

  it("all accumulated interest tax is paid in the repayment year", () => {
    // 3 years × 15 000 € × 42 % (DEFAULT_PERSONAL_TAX_STEPS rate) = 18 900 €
    const input = buildBulletInput();
    const result = calculateProjection(input);
    const repaymentRow = result.rows[3]; // year === loanTermYears

    expect(repaymentRow.personGuvTax).toBeCloseTo(18900, 2);
  });

  it("total net interest over the term equals gross minus total tax (same as annual taxation)", () => {
    // Non-bullet: tax paid each year. Bullet: same total, different timing.
    // Compare against a non-bullet loan with 0 % repayment so the outstanding balance is identical.
    const bulletInput = buildBulletInput();

    const annualValues = { ...DEFAULT_FORM_VALUES, ...baseOverrides, loanRepaymentRate: "0" };
    const annualValidation = validateFormValues(getEffectiveFormValues(annualValues, true), false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    if (!annualValidation.input || !taxValidation.parsedSteps) {
      throw new Error("inputs must be valid");
    }
    const annualInput = createProjectionInput(
      annualValidation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
      false, // NOT a bullet loan
    );

    const bulletResult = calculateProjection(bulletInput);
    const annualResult = calculateProjection(annualInput);

    // Cumulative tax at the repayment year (year 3) must equal what annual taxation would have charged.
    expect(bulletResult.rows[3].personCumulativeInterestTax).toBeCloseTo(
      annualResult.rows[3].personCumulativeInterestTax,
      2,
    );
  });

  it("no tax in any year after the loan is fully repaid", () => {
    const input = buildBulletInput({ projectionYears: "5" });
    const result = calculateProjection(input);

    // Years 4 and 5 have no remaining loan → no interest, no tax
    expect(result.rows[4].personGuvTax).toBe(0);
    expect(result.rows[5].personGuvTax).toBe(0);
  });
});

describe("selfUse KfW loan", () => {
  function buildInput(overrides = {}) {
    const values = { ...DEFAULT_FORM_VALUES, ...overrides };
    const validation = validateFormValues(getEffectiveFormValues(values, true), false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    if (!validation.input || !taxValidation.parsedSteps) {
      throw new Error("inputs must be valid");
    }
    return createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
    );
  }

  it("without KfW loan, selfUseRemainingKfwLoan is 0 at year 0", () => {
    const input = buildInput({ selfUseKfwLoanAmount: "0" });
    const result = calculateProjection(input);
    const row0 = result.rows[0];
    expect(row0.selfUseRemainingKfwLoan).toBe(0);
    expect(row0.selfUseKfwInterest).toBe(0);
    expect(row0.selfUseKfwRepayment).toBe(0);
  });

  it("KfW loan boosts initial cash but keeps selfUseWealth neutral at year 0", () => {
    const withoutKfw = buildInput({ selfUseKfwLoanAmount: "0" });
    const withKfw = buildInput({ selfUseKfwLoanAmount: "100000", selfUseKfwLoanInterestRate: "0.01", selfUseKfwLoanTermYears: "10" });

    const withoutResult = calculateProjection(withoutKfw);
    const withResult = calculateProjection(withKfw);

    // Wealth at year 0 should be the same (loan increases cash but is a liability)
    expect(withResult.rows[0].selfUseWealth).toBeCloseTo(withoutResult.rows[0].selfUseWealth, 2);
    expect(withResult.rows[0].selfUseRemainingKfwLoan).toBe(100000);
  });

  it("KfW loan is repaid evenly over the term", () => {
    const input = buildInput({ selfUseKfwLoanAmount: "100000", selfUseKfwLoanInterestRate: "0.01", selfUseKfwLoanTermYears: "10" });
    const result = calculateProjection(input);

    // Each year should repay 10,000 (100,000 / 10 years)
    expect(result.rows[1].selfUseKfwRepayment).toBeCloseTo(10000, 2);
    expect(result.rows[1].selfUseRemainingKfwLoan).toBeCloseTo(90000, 2);

    // After term, loan should be fully repaid
    expect(result.rows[10].selfUseRemainingKfwLoan).toBeCloseTo(0, 2);
  });

  it("KfW annual interest is charged on the remaining balance", () => {
    // Interest rate "1" is a form value string representing 1 % p.a. (divided by 100 in validateFormValues)
    const input = buildInput({ selfUseKfwLoanAmount: "100000", selfUseKfwLoanInterestRate: "1", selfUseKfwLoanTermYears: "10" });
    const result = calculateProjection(input);

    // Year 1: interest = 100,000 * 1% = 1,000
    expect(result.rows[1].selfUseKfwInterest).toBeCloseTo(1000, 2);
    // Year 2: remaining = 90,000; interest = 90,000 * 1% = 900
    expect(result.rows[2].selfUseKfwInterest).toBeCloseTo(900, 2);
  });

  it("after KfW loan is repaid, no more KfW payments occur", () => {
    const input = buildInput({ selfUseKfwLoanAmount: "100000", selfUseKfwLoanInterestRate: "0.01", selfUseKfwLoanTermYears: "10", projectionYears: "15" });
    const result = calculateProjection(input);

    // Year 11 onwards: no KfW payments
    expect(result.rows[11].selfUseKfwRepayment).toBe(0);
    expect(result.rows[11].selfUseKfwInterest).toBe(0);
    expect(result.rows[11].selfUseRemainingKfwLoan).toBe(0);
  });
});

describe("inflation rate", () => {
  // Overrides that guarantee immediate property ownership (no deferred purchase):
  // initialCash = 1 000 000 - 0 - 0 + 0 - 200 000 - 0 = 800 000 > 0
  const immediateOwnershipOverrides = {
    initialCapital: "1000000",
    foundationSetupCost: "0",
    loanAmount: "0",
    buildingValue: "200000",
    landValue: "0",
    realEstateTaxRate: "0",
  };

  function buildInflationInput(inflationRatePct, overrides = {}) {
    const values = {
      ...DEFAULT_FORM_VALUES,
      ...immediateOwnershipOverrides,
      ...overrides,
      inflationRate: String(inflationRatePct),
    };
    const validation = validateFormValues(getEffectiveFormValues(values, true), false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    if (!validation.input || !taxValidation.parsedSteps) {
      throw new Error("inputs must be valid");
    }
    return createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
    );
  }

  it("with inflationRate 0, year-1 guvRent equals base annualRent", () => {
    const input = buildInflationInput(0, { monthlyRent: "1000" });
    const result = calculateProjection(input);
    expect(result.rows[1].guvRent).toBeCloseTo(12000, 2);
  });

  it("guvRent grows by inflation factor each year", () => {
    const input = buildInflationInput(10, { monthlyRent: "1000" });
    const result = calculateProjection(input);
    // Year 1: factor = (1.10)^0 = 1 → rent = 12 000
    expect(result.rows[1].guvRent).toBeCloseTo(12000, 2);
    // Year 2: factor = (1.10)^1 = 1.10 → rent = 13 200
    expect(result.rows[2].guvRent).toBeCloseTo(13200, 2);
    // Year 3: factor = (1.10)^2 = 1.21 → rent = 14 520
    expect(result.rows[3].guvRent).toBeCloseTo(14520, 2);
  });

  it("guvAdminCost grows by inflation factor each year", () => {
    const input = buildInflationInput(10, { annualAdminCost: "1000" });
    const result = calculateProjection(input);
    // Year 1: factor = 1 → cost = 1 000
    expect(result.rows[1].guvAdminCost).toBeCloseTo(1000, 2);
    // Year 2: factor = 1.10 → cost = 1 100
    expect(result.rows[2].guvAdminCost).toBeCloseTo(1100, 2);
  });

  it("inflation increases foundationWealth over no-inflation baseline when rent exceeds admin cost", () => {
    // monthly rent 1 000 → annual rent 12 000, admin cost 1 500 → net positive, so inflation helps
    const baseInput = buildInflationInput(0, { monthlyRent: "1000", annualAdminCost: "1500" });
    const inflatedInput = buildInflationInput(2, { monthlyRent: "1000", annualAdminCost: "1500" });
    const baseResult = calculateProjection(baseInput);
    const inflatedResult = calculateProjection(inflatedInput);
    const lastYear = inflatedResult.rows.length - 1;
    expect(inflatedResult.rows[lastYear].foundationWealth).toBeGreaterThan(
      baseResult.rows[lastYear].foundationWealth,
    );
  });
});

describe("validateMaintenanceEvents", () => {
  it("accepts full type events", () => {
    const { invalidIndices, parsedEvents } = validateMaintenanceEvents([
      { year: "2", amount: "3000", type: "full" },
    ]);
    expect(invalidIndices).toEqual([]);
    expect(parsedEvents).toHaveLength(1);
    expect(parsedEvents[0]).toMatchObject({ year: 2, amount: 3000, type: "full" });
  });

  it("accepts spread type with valid spreadYears", () => {
    const { invalidIndices, parsedEvents } = validateMaintenanceEvents([
      { year: "3", amount: "5000", type: "spread", spreadYears: "3" },
    ]);
    expect(invalidIndices).toEqual([]);
    expect(parsedEvents[0]).toMatchObject({ year: 3, amount: 5000, type: "spread", spreadYears: 3 });
  });

  it("defaults spreadYears to 5 when omitted for spread type", () => {
    const { invalidIndices, parsedEvents } = validateMaintenanceEvents([
      { year: "1", amount: "1000", type: "spread" },
    ]);
    expect(invalidIndices).toEqual([]);
    expect(parsedEvents[0].spreadYears).toBe(5);
  });

  it("rejects spread type with spreadYears > 5", () => {
    const { invalidIndices } = validateMaintenanceEvents([
      { year: "1", amount: "1000", type: "spread", spreadYears: "6" },
    ]);
    expect(invalidIndices).toEqual([0]);
  });

  it("rejects spread type with spreadYears < 1", () => {
    const { invalidIndices } = validateMaintenanceEvents([
      { year: "1", amount: "1000", type: "spread", spreadYears: "0" },
    ]);
    expect(invalidIndices).toEqual([0]);
  });

  it("rejects afa type (removed)", () => {
    const { invalidIndices } = validateMaintenanceEvents([
      { year: "1", amount: "1000", type: "afa" },
    ]);
    expect(invalidIndices).toEqual([0]);
  });
});

describe("spread maintenance deduction", () => {
  // Overrides that guarantee immediate property ownership with no inflation or loan.
  const baseOverrides = {
    initialCapital: "1000000",
    foundationSetupCost: "0",
    loanAmount: "0",
    buildingValue: "200000",
    landValue: "0",
    realEstateTaxRate: "0",
    depreciationRate: "2",
    monthlyRent: "0",
    annualAdminCost: "0",
    inflationRate: "0",
    projectionYears: "10",
    saverAllowance: "0",
  };

  function buildInputWithMaintenance(maintenanceEvents) {
    const values = { ...DEFAULT_FORM_VALUES, ...baseOverrides };
    const validation = validateFormValues(getEffectiveFormValues(values, true), false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    if (!validation.input || !taxValidation.parsedSteps) {
      throw new Error("inputs must be valid");
    }
    return createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
      false,
      false,
      false,
      maintenanceEvents,
    );
  }

  it("spread over 5 years deducts 1/5 of amount each year for 5 years", () => {
    const events = [{ year: 1, amount: 5000, type: "spread", spreadYears: 5 }];
    const input = buildInputWithMaintenance(events);
    const result = calculateProjection(input);

    expect(result.rows[1].guvMaintenanceSpreadDeduction).toBeCloseTo(1000, 2);
    expect(result.rows[2].guvMaintenanceSpreadDeduction).toBeCloseTo(1000, 2);
    expect(result.rows[3].guvMaintenanceSpreadDeduction).toBeCloseTo(1000, 2);
    expect(result.rows[4].guvMaintenanceSpreadDeduction).toBeCloseTo(1000, 2);
    expect(result.rows[5].guvMaintenanceSpreadDeduction).toBeCloseTo(1000, 2);
    expect(result.rows[6].guvMaintenanceSpreadDeduction).toBeCloseTo(0, 2);
  });

  it("spread over 1 year deducts full amount only in the event year", () => {
    const events = [{ year: 2, amount: 6000, type: "spread", spreadYears: 1 }];
    const input = buildInputWithMaintenance(events);
    const result = calculateProjection(input);

    expect(result.rows[1].guvMaintenanceSpreadDeduction).toBeCloseTo(0, 2);
    expect(result.rows[2].guvMaintenanceSpreadDeduction).toBeCloseTo(6000, 2);
    expect(result.rows[3].guvMaintenanceSpreadDeduction).toBeCloseTo(0, 2);
  });

  it("spread deduction reduces taxableResult (guvResult) in each spread year", () => {
    const events = [{ year: 1, amount: 3000, type: "spread", spreadYears: 3 }];
    const input = buildInputWithMaintenance(events);
    const result = calculateProjection(input);

    // rent = 0, adminCost = 0, interest = 0, depreciation = building * 2%
    const depreciation = 200000 * 0.02;
    const spreadPortion = 3000 / 3;
    expect(result.rows[1].guvResult).toBeCloseTo(-depreciation - spreadPortion, 2);
    expect(result.rows[2].guvResult).toBeCloseTo(-depreciation - spreadPortion, 2);
    expect(result.rows[3].guvResult).toBeCloseTo(-depreciation - spreadPortion, 2);
    expect(result.rows[4].guvResult).toBeCloseTo(-depreciation, 2);
  });

  it("full type deducts entire amount in the event year only", () => {
    const events = [{ year: 2, amount: 4000, type: "full", spreadYears: 5 }];
    const input = buildInputWithMaintenance(events);
    const result = calculateProjection(input);

    expect(result.rows[1].guvMaintenanceFullDeduction).toBeCloseTo(0, 2);
    expect(result.rows[2].guvMaintenanceFullDeduction).toBeCloseTo(4000, 2);
    expect(result.rows[3].guvMaintenanceFullDeduction).toBeCloseTo(0, 2);
    expect(result.rows[2].guvMaintenanceSpreadDeduction).toBeCloseTo(0, 2);
  });
});

describe("etfCostRatio", () => {
  it("includes etfCostRatio in FIELD_DEFINITIONS with default value 0", () => {
    const field = FIELD_DEFINITIONS.find((f) => f.id === "etfCostRatio");
    expect(field).toBeDefined();
    expect(field.defaultValue).toBe(0);
    expect(field.min).toBe(0);
  });

  it("reduces ETF return and final balance when cost ratio is applied in applyEtfYear", () => {
    const baseResult = applyEtfYear({
      cash: 0,
      etfBalance: 10000,
      etfContributions: 10000,
      etfTaxedGains: 0,
      returnRate: 0.05,
      costRatio: 0,
      basisInterestRate: 0,
      taxRate: 0.25,
      partialExemptionRate: 0.3,
      saverAllowance: 0,
    });

    const costResult = applyEtfYear({
      cash: 0,
      etfBalance: 10000,
      etfContributions: 10000,
      etfTaxedGains: 0,
      returnRate: 0.05,
      costRatio: 0.005, // 0.5% TER
      basisInterestRate: 0,
      taxRate: 0.25,
      partialExemptionRate: 0.3,
      saverAllowance: 0,
    });

    expect(costResult.grossEtfReturn).toBeLessThan(baseResult.grossEtfReturn);
    expect(costResult.etfBalanceAfterTax).toBeLessThan(baseResult.etfBalanceAfterTax);
  });
});

describe("Layout metadata and viewport configuration", () => {
  it("defines core metadata properties", () => {
    expect(metadata.title).toBe("Familienstiftung-Rechner");
    expect(metadata.description).toBeTypeOf("string");
    expect(metadata.applicationName).toBe("Familienstiftung-Rechner");
    expect(metadata.manifest).toBe("/manifest.webmanifest");
    expect(metadata.icons).toBeDefined();
    expect(metadata.icons.icon).toHaveLength(2);
    expect(metadata.appleWebApp.capable).toBe(true);
    expect(metadata.openGraph).toBeDefined();
    expect(metadata.openGraph.type).toBe("website");
    expect(metadata.twitter).toBeDefined();
    expect(metadata.robots.index).toBe(true);
    expect(metadata.keywords).toContain("Familienstiftung");
  });

  it("defines viewport configuration", () => {
    expect(viewport.themeColor).toBe("#0f4c81");
    expect(viewport.width).toBe("device-width");
    expect(viewport.initialScale).toBe(1);
  });
});

describe("parseQueryParams", () => {
  it("parses all supported query parameters and source as strings", () => {
    const search =
      "?source=buisness-calculation&initialCapital=245123.46&etfReturnRate=7.5&inflationRate=2.2&etfBasisInterestRate=2.53&saverAllowance=1000&projectionYears=15";
    expect(parseQueryParams(search)).toEqual({
      formValues: {
        initialCapital: "245123.46",
        etfReturnRate: "7.5",
        inflationRate: "2.2",
        etfBasisInterestRate: "2.53",
        saverAllowance: "1000",
        projectionYears: "15",
      },
      source: "buisness-calculation",
    });
  });

  it("returns empty formValues when search is empty or missing", () => {
    expect(parseQueryParams("")).toEqual({ formValues: {} });
    expect(parseQueryParams(null)).toEqual({ formValues: {} });
    expect(parseQueryParams(undefined)).toEqual({ formValues: {} });
  });

  it("ignores unknown parameters", () => {
    const search = "?foo=bar&loanAmount=500000&initialCapital=150000";
    expect(parseQueryParams(search)).toEqual({
      formValues: {
        initialCapital: "150000",
      },
    });
  });

  it("discards non-finite, empty, and negative values", () => {
    const search =
      "?initialCapital=-100&etfReturnRate=NaN&inflationRate=Infinity&etfBasisInterestRate=-Infinity&saverAllowance=abc&projectionYears=-5&source=%20%20";
    expect(parseQueryParams(search)).toEqual({
      formValues: {},
    });
  });

  it("accepts zero values for non-negative numeric parameters", () => {
    const search = "?initialCapital=0&etfReturnRate=0&inflationRate=0&etfBasisInterestRate=0&saverAllowance=0";
    expect(parseQueryParams(search)).toEqual({
      formValues: {
        initialCapital: "0",
        etfReturnRate: "0",
        inflationRate: "0",
        etfBasisInterestRate: "0",
        saverAllowance: "0",
      },
    });
  });

  it("clamps projectionYears to 1..50 and rounds non-integers", () => {
    expect(parseQueryParams("?projectionYears=0")).toEqual({
      formValues: { projectionYears: "1" },
    });
    expect(parseQueryParams("?projectionYears=1")).toEqual({
      formValues: { projectionYears: "1" },
    });
    expect(parseQueryParams("?projectionYears=50")).toEqual({
      formValues: { projectionYears: "50" },
    });
    expect(parseQueryParams("?projectionYears=100")).toEqual({
      formValues: { projectionYears: "50" },
    });
    expect(parseQueryParams("?projectionYears=15.6")).toEqual({
      formValues: { projectionYears: "16" },
    });
  });

  it("accepts URLSearchParams instances", () => {
    const params = new URLSearchParams({ initialCapital: "300000", source: "buisness-calculation" });
    expect(parseQueryParams(params)).toEqual({
      formValues: { initialCapital: "300000" },
      source: "buisness-calculation",
    });
  });
});

describe("loss carryforward", () => {
  it("foundation KSt loss in year 1 reduces KSt in year 2", () => {
    const baseInput = createProjectionInput(
      validateFormValues(
        getEffectiveFormValues(
          {
            ...DEFAULT_FORM_VALUES,
            initialCapital: "400000",
            foundationSetupCost: "0",
            annualAdminCost: "0",
            loanAmount: "300000",
            loanInterestRate: "3",
            loanRepaymentRate: "2",
            buildingValue: "200000",
            landValue: "200000",
            realEstateTaxRate: "5",
            monthlyRent: "2000",
            depreciationRate: "2",
            etfReturnRate: "0",
            etfBasisInterestRate: "0",
            projectionYears: "2",
          },
          true,
        ),
      ).input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      [{ fromYear: 1, rate: 0.42 }],
      true,
      false,
      false,
      false,
      [{ year: 1, amount: 20000, type: "full", spreadYears: 1 }],
    );

    const noLossInput = { ...baseInput, maintenanceEvents: [] };
    const withLossResult = calculateProjection(baseInput);
    const noLossResult = calculateProjection(noLossInput);

    const year1WithLoss = withLossResult.rows.find((r) => r.year === 1);
    const year2WithLoss = withLossResult.rows.find((r) => r.year === 2);
    const year2NoLoss = noLossResult.rows.find((r) => r.year === 2);

    expect(year1WithLoss.guvResult).toBeLessThan(0);
    expect(year1WithLoss.guvKstAmount).toBe(0);
    expect(year1WithLoss.guvLossCarryforward).toBeGreaterThan(0);
    expect(year2WithLoss.guvKstAmount).toBeLessThan(year2NoLoss.guvKstAmount);
  });

  it("tracks and applies private ETF loss carryforward across applyEtfYear calls", () => {
    // Deficit sale when ETF balance (80,000) is below contributions (100,000) realizes a loss
    const lossYear = applyEtfYear({
      cash: -20000,
      etfBalance: 80000,
      etfContributions: 100000,
      etfTaxedGains: 0,
      returnRate: 0,
      basisInterestRate: 0,
      taxRate: 0.26375,
      partialExemptionRate: 0.3,
      saverAllowance: 0,
      lossCarryforward: 0,
    });

    expect(lossYear.etfLossCarryforwardAfterYear).toBeGreaterThan(0);

    // Subsequent profitable year offsets Vorabpauschale and sale gain using the carryforward
    const gainYearWithCarryforward = applyEtfYear({
      cash: 0,
      etfBalance: 100000,
      etfContributions: 100000,
      etfTaxedGains: 0,
      returnRate: 0.05,
      basisInterestRate: 0.03,
      taxRate: 0.26375,
      partialExemptionRate: 0.3,
      saverAllowance: 0,
      lossCarryforward: lossYear.etfLossCarryforwardAfterYear,
    });

    const gainYearWithoutCarryforward = applyEtfYear({
      cash: 0,
      etfBalance: 100000,
      etfContributions: 100000,
      etfTaxedGains: 0,
      returnRate: 0.05,
      basisInterestRate: 0.03,
      taxRate: 0.26375,
      partialExemptionRate: 0.3,
      saverAllowance: 0,
      lossCarryforward: 0,
    });

    expect(gainYearWithCarryforward.vorabTax).toBeLessThan(gainYearWithoutCarryforward.vorabTax);
    expect(gainYearWithCarryforward.saleTax).toBeLessThan(gainYearWithoutCarryforward.saleTax);
  });
});

describe("multiple donors gift tax allowance", () => {
  it("applies two personal allowances for donorCount = 2 in tax class I (800,000 € -> 0 € tax)", () => {
    const input = createProjectionInput(
      validateFormValues(
        getEffectiveFormValues(
          {
            ...DEFAULT_FORM_VALUES,
            initialCapital: "800000",
            foundationSetupCost: "0",
            projectionYears: "1",
          },
          false,
        ),
      ).input,
      getRelationshipOption("class1-children-only"),
      false,
      [{ fromYear: 1, rate: 0.42 }],
      false,
      false,
      false,
      false,
      [],
      false,
      false,
      2,
    );

    const result = calculateProjection(input);
    expect(result.giftTaxAllowance).toBe(800_000);
    expect(result.taxableGiftBase).toBe(0);
    expect(result.giftTax).toBe(0);
  });

  it("applies progressive brackets per donor for donorCount = 2 above combined allowance", () => {
    const input = createProjectionInput(
      validateFormValues(
        getEffectiveFormValues(
          {
            ...DEFAULT_FORM_VALUES,
            initialCapital: "1000000",
            foundationSetupCost: "0",
            projectionYears: "1",
          },
          false,
        ),
      ).input,
      getRelationshipOption("class1-children-only"),
      false,
      [{ fromYear: 1, rate: 0.42 }],
      false,
      false,
      false,
      false,
      [],
      false,
      false,
      2,
    );

    const result = calculateProjection(input);
    // Each donor contributes 500,000 € minus 400,000 € allowance = 100,000 € taxable at 11 % = 11,000 €
    expect(result.giftTax).toBe(22_000);
  });
});

describe("ETF Teilfreistellung (§ 20 InvStG)", () => {
  it("parses foundationEtfPartialExemption and privateEtfPartialExemption in validateFormValues", () => {
    const validated = validateFormValues(
      getEffectiveFormValues(
        {
          ...DEFAULT_FORM_VALUES,
          foundationEtfPartialExemption: "15",
          privateEtfPartialExemption: "30",
        },
        false,
      ),
    );
    expect(validated.invalidIds).toEqual([]);
    expect(validated.input.foundationEtfPartialExemptionRate).toBeCloseTo(0.15, 6);
    expect(validated.input.privateEtfPartialExemptionRate).toBeCloseTo(0.3, 6);
  });

  it("reduces taxable Vorabpauschale and realized sale gain by 30 % with 30 % Teilfreistellung", () => {
    const noExemption = applyEtfYear({
      cash: 0,
      etfBalance: 100_000,
      etfContributions: 100_000,
      etfTaxedGains: 0,
      returnRate: 0.08,
      basisInterestRate: 0.03,
      taxRate: 0.25,
      partialExemptionRate: 0,
      saverAllowance: 0,
    });

    const thirtyPercentExemption = applyEtfYear({
      cash: 0,
      etfBalance: 100_000,
      etfContributions: 100_000,
      etfTaxedGains: 0,
      returnRate: 0.08,
      basisInterestRate: 0.03,
      taxRate: 0.25,
      partialExemptionRate: 0.3,
      saverAllowance: 0,
    });

    expect(thirtyPercentExemption.vorabTaxableGain).toBeCloseTo(
      noExemption.vorabTaxableGain * 0.7,
      6,
    );

    const saleNoExemption = computeEtfSaleTaxData(108_000, 100_000, 0, 0.25, 0);
    const saleThirtyPercent = computeEtfSaleTaxData(108_000, 100_000, 0, 0.25, 0.3);
    expect(saleThirtyPercent.taxableSaleGain).toBeCloseTo(
      saleNoExemption.taxableSaleGain * 0.7,
      6,
    );
  });
});

describe("property appreciation rate", () => {
  it("compounds property market value in net wealth while keeping AfA based on initial buildingValue", () => {
    const baseValues = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "400000",
        loanAmount: "300000",
        buildingValue: "200000",
        landValue: "200000",
        propertyAppreciationRate: "0",
        projectionYears: "5",
      },
      true,
    );
    const appreciatedValues = { ...baseValues, propertyAppreciationRate: "3" };

    const baseRes = calculateProjection(
      createProjectionInput(
        validateFormValues(baseValues, false).input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        [{ fromYear: 1, rate: 0.42 }],
        true,
      ),
    );
    const appreciatedRes = calculateProjection(
      createProjectionInput(
        validateFormValues(appreciatedValues, false).input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        [{ fromYear: 1, rate: 0.42 }],
        true,
      ),
    );

    const baseYear5 = baseRes.rows[5];
    const appreciatedYear5 = appreciatedRes.rows[5];

    expect(appreciatedYear5.guvDepreciation).toBe(baseYear5.guvDepreciation);
    const expectedGain = 400_000 * Math.pow(1.03, 5) - 400_000;
    expect(appreciatedYear5.foundationWealth - baseYear5.foundationWealth).toBeCloseTo(
      expectedGain,
      4,
    );
    expect(appreciatedYear5.compareWealth - baseYear5.compareWealth).toBeCloseTo(
      expectedGain,
      4,
    );
  });
});

describe("Erbersatzsteuer installment vs lump sum (§ 24 ErbStG)", () => {
  it("spreads Erbersatzsteuer outflow across multiple years in installment mode and pays lump sum when disabled", () => {
    const baseValues = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "1500000",
        foundationSetupCost: "0",
        annualAdminCost: "0",
        loanAmount: "0",
        etfReturnRate: "4",
        etfBasisInterestRate: "0",
        projectionYears: "35",
      },
      false,
    );
    const validated = validateFormValues(baseValues, false).input;
    const relationship = getRelationshipOption("class1-children-only");

    const installmentRes = calculateProjection(
      createProjectionInput(
        validated,
        relationship,
        false,
        [{ fromYear: 1, rate: 0.42 }],
        false,
        false,
        false,
        false,
        [],
        false,
        false,
        1,
        true,
      ),
    );
    const lumpSumRes = calculateProjection(
      createProjectionInput(
        validated,
        relationship,
        false,
        [{ fromYear: 1, rate: 0.42 }],
        false,
        false,
        false,
        false,
        [],
        false,
        false,
        1,
        false,
      ),
    );

    const instYear30 = installmentRes.rows[30];
    const instYear31 = installmentRes.rows[31];
    const lumpYear30 = lumpSumRes.rows[30];
    const lumpYear31 = lumpSumRes.rows[31];

    expect(instYear30.erbsTriggeredAmount).toBeGreaterThan(0);
    expect(instYear30.erbsInstallmentPaid).toBeLessThan(instYear30.erbsTriggeredAmount);
    expect(instYear30.erbsRemainingLiability).toBeGreaterThan(0);
    expect(instYear31.erbsInstallmentPaid).toBeGreaterThan(0);

    expect(lumpYear30.erbsTriggeredAmount).toBeGreaterThan(0);
    expect(lumpYear30.erbsInstallmentPaid).toBeCloseTo(lumpYear30.erbsTriggeredAmount, 6);
    expect(lumpYear30.erbsRemainingLiability).toBe(0);
    expect(lumpYear31.erbsInstallmentPaid).toBe(0);
  });
});

describe("Spekulationsfrist comparison (§ 23 EStG)", () => {
  it("charges 0 € capital gains tax for private sale in year 11 while taxing foundation gain above book value", () => {
    const formValues = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "400000",
        loanAmount: "300000",
        buildingValue: "200000",
        landValue: "200000",
        realEstateTaxRate: "5",
        depreciationRate: "2",
        propertyAppreciationRate: "2",
        propertyExitYear: "11",
        projectionYears: "15",
      },
      true,
    );
    const result = calculateProjection(
      createProjectionInput(
        validateFormValues(formValues, false).input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        [{ fromYear: 1, rate: 0.42 }],
        true,
      ),
    );

    const exit = result.propertyExitComparison;
    expect(exit).not.toBeNull();
    expect(exit.exitYear).toBe(11);
    expect(exit.isPrivateTaxFree).toBe(true);
    expect(exit.privateCapitalGainsTax).toBe(0);
    expect(exit.privateNetProceeds).toBeCloseTo(exit.salePrice, 6);
    expect(exit.foundationGain).toBeGreaterThan(0);
    expect(exit.foundationCapitalGainsTax).toBeGreaterThan(0);
    expect(exit.foundationNetProceeds).toBeLessThan(exit.privateNetProceeds);
  });

  it("taxes private sale gain within the 10-year Spekulationsfrist (year 5)", () => {
    const formValues = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "400000",
        loanAmount: "300000",
        buildingValue: "200000",
        landValue: "200000",
        realEstateTaxRate: "5",
        depreciationRate: "2",
        propertyAppreciationRate: "2",
        propertyExitYear: "5",
        projectionYears: "10",
      },
      true,
    );
    const result = calculateProjection(
      createProjectionInput(
        validateFormValues(formValues, false).input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        [{ fromYear: 1, rate: 0.42 }],
        true,
      ),
    );

    const exit = result.propertyExitComparison;
    expect(exit).not.toBeNull();
    expect(exit.exitYear).toBe(5);
    expect(exit.isPrivateTaxFree).toBe(false);
    expect(exit.privateCapitalGainsTax).toBeGreaterThan(0);
  });
});

describe("adjustForInflation (real vs nominal)", () => {
  it("discounts nominal wealth by (1 + inflationRate)^year for positive years", () => {
    expect(adjustForInflation(100_000, 0, 0.02)).toBe(100_000);
    expect(adjustForInflation(100_000, 10, 0)).toBe(100_000);
    expect(adjustForInflation(121_899.44, 10, 0.02)).toBeCloseTo(
      121_899.44 / Math.pow(1.02, 10),
      6,
    );
  });
});

describe("Abgeltungsteuer with Kirchensteuer (§ 32d Abs. 1 EStG)", () => {
  it("computes effective rates for 0 %, 8 %, and 9 % church tax", () => {
    expect(calculateAbgeltungsteuerWithChurchTax(0)).toBeCloseTo(0.26375, 6);
    expect(calculateAbgeltungsteuerWithChurchTax(0.08)).toBeCloseTo(0.27818627, 6);
    expect(calculateAbgeltungsteuerWithChurchTax(0.09)).toBeCloseTo(0.2799511, 6);
  });
});

describe("calculateBreakEvenYear", () => {
  it("detects an early crossover, a late crossover, and no crossover", () => {
    const earlyRows = [
      { year: 0, foundationWealth: 80, personAssetPosition: 0, compareWealth: 100, etfOnlyWealth: 100 },
      { year: 1, foundationWealth: 95, personAssetPosition: 0, compareWealth: 100, etfOnlyWealth: 100 },
      { year: 2, foundationWealth: 105, personAssetPosition: 0, compareWealth: 100, etfOnlyWealth: 100 },
    ];
    expect(calculateBreakEvenYear(earlyRows, "rental", true)).toEqual({ year: 2, index: 2 });

    const lateRows = [
      { year: 0, foundationWealth: 50, personAssetPosition: 0, etfOnlyWealth: 100 },
      { year: 1, foundationWealth: 60, personAssetPosition: 0, etfOnlyWealth: 100 },
      { year: 2, foundationWealth: 80, personAssetPosition: 0, etfOnlyWealth: 100 },
      { year: 3, foundationWealth: 90, personAssetPosition: 0, etfOnlyWealth: 100 },
      { year: 4, foundationWealth: 110, personAssetPosition: 0, etfOnlyWealth: 100 },
    ];
    expect(calculateBreakEvenYear(lateRows, "etfOnly", false)).toEqual({ year: 4, index: 4 });

    const noCrossoverRows = [
      { year: 0, foundationWealth: 50, personAssetPosition: 0, compareWealth: 100 },
      { year: 1, foundationWealth: 60, personAssetPosition: 0, compareWealth: 105 },
      { year: 2, foundationWealth: 70, personAssetPosition: 0, compareWealth: 110 },
    ];
    expect(calculateBreakEvenYear(noCrossoverRows, "rental", true)).toBeNull();
  });
});

describe("calculateSensitivityMatrix2D", () => {
  it("produces 25 deterministic cells matching calculateProjection for each parameter pair", () => {
    const input = createProjectionInput(
      validateFormValues(getEffectiveFormValues(DEFAULT_FORM_VALUES, false), false).input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      [{ fromYear: 1, rate: 0.42 }],
      false,
    );

    const matrix = calculateSensitivityMatrix2D(input, "etfOnly", false);
    expect(matrix.etfRates).toHaveLength(5);
    expect(matrix.loanRates).toHaveLength(5);
    expect(matrix.cells).toHaveLength(5);
    expect(matrix.cells.flat()).toHaveLength(25);
    expect(matrix.cells[2][2].isBase).toBe(true);

    const cornerSim = calculateProjection({
      ...input,
      etfReturnRate: matrix.etfRates[0],
      loanInterestRate: matrix.loanRates[4],
    });
    const lastRow = cornerSim.rows[cornerSim.rows.length - 1];
    const expectedDelta =
      lastRow.foundationWealth + lastRow.personAssetPosition - lastRow.etfOnlyWealth;
    expect(matrix.cells[0][4].outcomeDelta).toBeCloseTo(expectedDelta, 6);
  });
});

describe("Gewerbesteuer option", () => {
  it("adds 14 % trade tax (3.5 % * 400 %) to foundation tax burden when Hebesatz is 400 %", () => {
    const baseValues = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "400000",
        foundationSetupCost: "0",
        annualAdminCost: "0",
        loanAmount: "0",
        buildingValue: "200000",
        landValue: "200000",
        realEstateTaxRate: "0",
        monthlyRent: "2000",
        depreciationRate: "2",
        etfReturnRate: "0",
        etfBasisInterestRate: "0",
        gewerbesteuerHebesatz: "0",
        projectionYears: "1",
      },
      true,
    );
    const withGewStValues = { ...baseValues, gewerbesteuerHebesatz: "400" };

    const baseRes = calculateProjection(
      createProjectionInput(
        validateFormValues(baseValues, false).input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        [{ fromYear: 1, rate: 0.42 }],
        false,
      ),
    );
    const gewStRes = calculateProjection(
      createProjectionInput(
        validateFormValues(withGewStValues, false).input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        [{ fromYear: 1, rate: 0.42 }],
        false,
      ),
    );

    const baseRow = baseRes.rows[1];
    const gewStRow = gewStRes.rows[1];

    expect(baseRow.guvGewStAmount).toBe(0);
    expect(gewStRow.guvKstBase).toBeGreaterThan(0);
    expect(gewStRow.guvGewStAmount).toBeCloseTo(gewStRow.guvKstBase * 0.14, 6);
    expect(baseRow.foundationWealth - gewStRow.foundationWealth).toBeCloseTo(
      gewStRow.guvGewStAmount,
      6,
    );
  });
});

describe("loanInterestSteps", () => {
  it("updates loan interest and lender taxable interest from year 11 onward with loanInterestSteps", () => {
    const baseValues = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        loanAmount: "400000",
        loanInterestRate: "3",
        loanRepaymentRate: "0",
        saverAllowance: "0",
        projectionYears: "15",
      },
      false,
      false,
    );
    const interestValidation = validateLoanInterestSteps([{ fromYear: "11", rate: "6" }]);
    expect(interestValidation.parsedSteps).toEqual([{ fromYear: 11, rate: 0.06 }]);

    const res = calculateProjection(
      createProjectionInput(
        validateFormValues(baseValues, false).input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        [{ fromYear: 1, rate: 0.42 }],
        false,
        false,
        false,
        false,
        [],
        false,
        false,
        1,
        true,
        interestValidation.parsedSteps,
      ),
    );

    const year10 = res.rows[10];
    const year11 = res.rows[11];

    expect(year10.guvInterest).toBeCloseTo(12000, 2);
    expect(year10.personGuvInterest).toBeCloseTo(12000, 2);
    expect(year10.personGuvTax).toBeCloseTo(12000 * 0.42, 2);

    expect(year11.guvInterest).toBeCloseTo(24000, 2);
    expect(year11.personGuvInterest).toBeCloseTo(24000, 2);
    expect(year11.personGuvTax).toBeCloseTo(24000 * 0.42, 2);
  });
});

describe("FIELD_DEFINITIONS helpText", () => {
  it("ensures every defined helpText in FIELD_DEFINITIONS is a non-empty string", () => {
    const fieldsWithHelp = FIELD_DEFINITIONS.filter((field) => field.helpText !== undefined);
    expect(fieldsWithHelp.length).toBeGreaterThan(0);
    for (const field of fieldsWithHelp) {
      expect(typeof field.helpText).toBe("string");
      expect(field.helpText.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("FOUNDATION_PRESETS", () => {
  it("provides three valid presets that pass validateFormValues", () => {
    expect(FOUNDATION_PRESETS).toHaveLength(3);
    for (const preset of FOUNDATION_PRESETS) {
      const mergedValues = {
        ...DEFAULT_FORM_VALUES,
        ...preset.config.formValues,
      };
      const effective = getEffectiveFormValues(
        mergedValues,
        Boolean(preset.config.includeRealEstate),
        Boolean(preset.config.includeDistributions),
      );
      const validation = validateFormValues(effective, false);
      expect(validation.invalidIds).toEqual([]);
      expect(validation.input).not.toBeNull();
    }
  });
});

describe("calculateTaxBreakdown", () => {
  it("sums all tax types to the exact total taxes in the yearly rows", () => {
    const churchRate = 0.09;
    const abgeltungRate = calculateAbgeltungsteuerWithChurchTax(churchRate);
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "600000",
        loanAmount: "400000",
        annualDistribution: "10000",
        privateEtfTaxRate: String((abgeltungRate * 100).toFixed(6)),
        destinatarTaxRate: String((abgeltungRate * 100).toFixed(6)),
      },
      true,
      true,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      true,
    );
    const result = calculateProjection(input);
    const breakdown = calculateTaxBreakdown(result, {
      compareType: "rental",
      includeRealEstate: true,
      churchTaxRate: churchRate,
    });

    expect(breakdown.items).toHaveLength(TAX_BREAKDOWN_ITEMS.length);

    const expectedFoundationTotal =
      result.giftTax +
      (result.purchaseYear !== null ? result.realEstateTax : 0) +
      result.rows.reduce(
        (sum, row) =>
          sum +
          (row.erbsInstallmentPaid ?? 0) +
          (row.guvKstAmount ?? 0) +
          (row.guvGewStAmount ?? 0) +
          (row.foundationVorabTax ?? 0) +
          (row.foundationEtfSaleTax ?? 0) +
          (row.etfSaleTaxForPurchase ?? 0) +
          (row.guvMaintenanceEtfSaleTax ?? 0) +
          (row.distributionEtfSaleTax ?? 0) +
          (row.personVorabTax ?? 0) +
          (row.personEtfSaleTax ?? 0) +
          (row.distributionTax ?? 0) +
          (row.personGuvTax ?? 0),
        0,
      );

    const expectedPrivateTotal =
      result.privateRealEstateTax +
      result.rows.reduce(
        (sum, row) =>
          sum +
          (row.compareIncomeTax ?? 0) +
          (row.compareVorabTax ?? 0) +
          (row.compareEtfSaleTax ?? 0) +
          (row.compareMaintenanceEtfSaleTax ?? 0),
        0,
      );

    expect(breakdown.foundationTotal).toBeCloseTo(expectedFoundationTotal, 2);
    expect(breakdown.privateTotal).toBeCloseTo(expectedPrivateTotal, 2);
    expect(breakdown.foundation.churchTax).toBeGreaterThan(0);
    expect(breakdown.private.churchTax).toBeGreaterThan(0);
  });

  it("handles etfOnly and selfUse comparison modes", () => {
    const effective = getEffectiveFormValues(DEFAULT_FORM_VALUES, true, false);
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      true,
    );
    const result = calculateProjection(input);

    const etfOnlyBreakdown = calculateTaxBreakdown(result, {
      compareType: "etfOnly",
      includeRealEstate: true,
      churchTaxRate: 0,
    });
    expect(etfOnlyBreakdown.private.realEstateTax).toBe(0);
    expect(etfOnlyBreakdown.private.personalTax).toBe(0);
    expect(etfOnlyBreakdown.private.churchTax).toBe(0);

    const selfUseBreakdown = calculateTaxBreakdown(result, {
      compareType: "selfUse",
      includeRealEstate: true,
      churchTaxRate: 0,
    });
    expect(selfUseBreakdown.private.realEstateTax).toBeCloseTo(result.privateRealEstateTax, 2);
    expect(selfUseBreakdown.private.personalTax).toBe(0);
  });
});

describe("calculateStructureCostVsTaxSavings", () => {
  it("computes cumulative structure cost, tax savings, return on cost, and payback year", () => {
    const mockResult = {
      foundationSetupCost: 5000,
      giftTax: 0,
      realEstateTax: 0,
      privateRealEstateTax: 0,
      purchaseYear: null,
      rows: [
        { year: 0 },
        {
          year: 1,
          guvAdminCost: 1000,
          erbsInstallmentPaid: 0,
          guvKstAmount: 1000,
          guvGewStAmount: 0,
          foundationVorabTax: 0,
          foundationEtfSaleTax: 0,
          etfSaleTaxForPurchase: 0,
          guvMaintenanceEtfSaleTax: 0,
          distributionEtfSaleTax: 0,
          personVorabTax: 0,
          personEtfSaleTax: 0,
          distributionTax: 0,
          personGuvTax: 0,
          compareIncomeTax: 4000,
          compareVorabTax: 0,
          compareEtfSaleTax: 0,
          compareMaintenanceEtfSaleTax: 0,
        },
        {
          year: 2,
          guvAdminCost: 1000,
          erbsInstallmentPaid: 0,
          guvKstAmount: 1000,
          guvGewStAmount: 0,
          foundationVorabTax: 0,
          foundationEtfSaleTax: 0,
          etfSaleTaxForPurchase: 0,
          guvMaintenanceEtfSaleTax: 0,
          distributionEtfSaleTax: 0,
          personVorabTax: 0,
          personEtfSaleTax: 0,
          distributionTax: 0,
          personGuvTax: 0,
          compareIncomeTax: 6000,
          compareVorabTax: 0,
          compareEtfSaleTax: 0,
          compareMaintenanceEtfSaleTax: 0,
        },
      ],
    };

    // Year 1: cost = 6000, taxSaving = 3000 -> no payback yet
    // Year 2: cost = 7000, taxSaving = 8000 -> payback in year 2!
    // returnOnCost = (8000 - 7000) / 7000 = 1/7
    const analysis = calculateStructureCostVsTaxSavings(/** @type {any} */ (mockResult), {
      compareType: "rental",
      includeRealEstate: true,
    });
    expect(analysis.paybackYear).toBe(2);
    expect(analysis.finalStructureCost).toBe(7000);
    expect(analysis.finalTaxSaving).toBe(8000);
    expect(analysis.netBenefit).toBe(1000);
    expect(analysis.returnOnCost).toBeCloseTo(1 / 7, 6);
  });

  it("returns null paybackYear when tax savings never exceed structure cost", () => {
    const mockResult = {
      foundationSetupCost: 20000,
      giftTax: 10000,
      realEstateTax: 0,
      privateRealEstateTax: 0,
      purchaseYear: null,
      rows: [
        { year: 0 },
        {
          year: 1,
          guvAdminCost: 3000,
          guvKstAmount: 500,
          compareIncomeTax: 1000,
        },
      ],
    };

    const analysis = calculateStructureCostVsTaxSavings(/** @type {any} */ (mockResult), {
      compareType: "rental",
      includeRealEstate: true,
    });
    expect(analysis.paybackYear).toBeNull();
    expect(analysis.finalStructureCost).toBe(23000);
    expect(analysis.finalTaxSaving).toBe(-9500);
  });
});

describe("degressive depreciation (§ 7 Abs. 5a EStG)", () => {
  it("computes 5 % degressive AfA for the first 3 years, switches to linear, and never exceeds building value", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "1000000",
        loanAmount: "0",
        buildingValue: "400000",
        landValue: "100000",
        realEstateTaxRate: "0",
        depreciationRate: "3",
        projectionYears: "50",
      },
      true,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      true,
      false,
      false,
      false,
      [],
      false,
      false,
      1,
      true,
      [],
      "degressive",
    );
    const result = calculateProjection(input);

    // Year 1: 400,000 * 5% = 20,000
    expect(result.rows[1].guvDepreciation).toBeCloseTo(20000, 2);
    // Year 2: 380,000 * 5% = 19,000
    expect(result.rows[2].guvDepreciation).toBeCloseTo(19000, 2);
    // Year 3: 361,000 * 5% = 18,050
    expect(result.rows[3].guvDepreciation).toBeCloseTo(18050, 2);

    // Switch to linear occurs in year 15 when 1 / (33.333 - 14) > 5%
    // Year 14 is still degressive (< year 13), year 15 switches (> year 14 * 0.95) and stays constant
    expect(result.rows[14].guvDepreciation).toBeLessThan(result.rows[13].guvDepreciation);
    expect(result.rows[15].guvDepreciation).toBeGreaterThan(result.rows[14].guvDepreciation * 0.95);
    expect(result.rows[16].guvDepreciation).toBeCloseTo(result.rows[15].guvDepreciation, 2);

    const totalDepreciation = result.rows
      .slice(1)
      .reduce((sum, row) => sum + row.guvDepreciation, 0);
    expect(totalDepreciation).toBeLessThanOrEqual(400000 + 1e-6);
  });
});

describe("additional endowments over time (Zustiftungen)", () => {
  it("applies gift tax and increases foundation capital from the endowment year onward", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "400000",
        loanAmount: "0",
        projectionYears: "10",
      },
      false,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const baseInput = createProjectionInput(
      validation.input,
      getRelationshipOption("children"), // 400k allowance, already used at year 0
      false,
      taxValidation.parsedSteps,
      false,
    );
    const baseResult = calculateProjection(baseInput);

    const withEndowmentInput = createProjectionInput(
      validation.input,
      getRelationshipOption("children"),
      false,
      taxValidation.parsedSteps,
      false,
      false,
      false,
      false,
      [],
      false,
      false,
      1,
      true,
      [],
      "linear",
      [{ year: 5, amount: 100000, donor: 1 }],
    );
    const withEndowmentResult = calculateProjection(withEndowmentInput);

    // Years 1-4 must be identical
    expect(withEndowmentResult.rows[4].foundationWealth).toBeCloseTo(
      baseResult.rows[4].foundationWealth,
      2,
    );

    // Year 5: 100,000 taxable in bracket II (up to 300k: 11 % in Tax Class I) -> 11,000 gift tax, 89,000 net
    expect(withEndowmentResult.rows[5].additionalEndowmentGross).toBe(100000);
    expect(withEndowmentResult.rows[5].additionalEndowmentGiftTax).toBeCloseTo(11000, 2);
    expect(withEndowmentResult.rows[5].additionalEndowmentNet).toBeCloseTo(89000, 2);
    expect(withEndowmentResult.rows[5].foundationWealth).toBeGreaterThan(
      baseResult.rows[5].foundationWealth + 85000,
    );
  });
});

describe("findOptimalLoanInterestRate", () => {
  it("deterministically returns the rate within [minRate, maxRate] with highest total family wealth", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "400000",
        loanAmount: "300000",
        projectionYears: "20",
      },
      false,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
    );

    const opt1 = findOptimalLoanInterestRate(input, {
      minRate: 0.02,
      maxRate: 0.05,
      step: 0.001,
    });
    const opt2 = findOptimalLoanInterestRate(input, {
      minRate: 0.02,
      maxRate: 0.05,
      step: 0.001,
    });

    expect(opt1.bestRate).toBeGreaterThanOrEqual(0.02);
    expect(opt1.bestRate).toBeLessThanOrEqual(0.05);
    expect(opt1.bestRate).toBe(opt2.bestRate);
    expect(opt1.bestTotalWealth).toBe(opt2.bestTotalWealth);
    for (const candidate of opt1.candidates) {
      expect(opt1.bestTotalWealth).toBeGreaterThanOrEqual(candidate.totalWealth);
    }
  });
});

describe("accumulating against distributing ETF", () => {
  it("taxes yearly distributions with partial exemption, reinvests net, and equals accumulating at 0 % yield", () => {
    const acc = applyEtfYear({
      cash: 0,
      etfBalance: 100000,
      etfContributions: 100000,
      etfTaxedGains: 0,
      returnRate: 0.07,
      costRatio: 0,
      basisInterestRate: 0.02,
      taxRate: 0.25,
      partialExemptionRate: 0.3,
      saverAllowance: 1000,
      distributionYield: 0,
    });
    const accDefault = applyEtfYear({
      cash: 0,
      etfBalance: 100000,
      etfContributions: 100000,
      etfTaxedGains: 0,
      returnRate: 0.07,
      costRatio: 0,
      basisInterestRate: 0.02,
      taxRate: 0.25,
      partialExemptionRate: 0.3,
      saverAllowance: 1000,
    });
    expect(acc.etfBalanceAfterTax).toBeCloseTo(accDefault.etfBalanceAfterTax, 6);
    expect(acc.etfDistributionTax).toBe(0);

    // 3 % distribution on 100,000 = 3,000 gross; 70 % taxable = 2,100; minus 1,000 allowance = 1,100
    // tax = 1,100 * 25 % = 275; Vorabpauschale is 0 because distribution (3,000) > base yield (1,400)
    const dist = applyEtfYear({
      cash: 0,
      etfBalance: 100000,
      etfContributions: 100000,
      etfTaxedGains: 0,
      returnRate: 0.07,
      costRatio: 0,
      basisInterestRate: 0.02,
      taxRate: 0.25,
      partialExemptionRate: 0.3,
      saverAllowance: 1000,
      distributionYield: 0.03,
    });
    expect(dist.grossDistribution).toBeCloseTo(3000, 2);
    expect(dist.etfDistributionTax).toBeCloseTo(275, 2);
    expect(dist.vorabTax).toBe(0);
    expect(dist.etfBalanceAfterTax).toBeCloseTo(107000 - 275, 2);
    expect(dist.etfContributionsAfterInvestment).toBeCloseTo(100000 + (3000 - 275), 2);
  });

  it("compares final wealth between distributing and accumulating ETFs", () => {
    const effective = getEffectiveFormValues(DEFAULT_FORM_VALUES, false, false);
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
      false,
      false,
      false,
      [],
      false,
      false,
      1,
      true,
      [],
      "linear",
      [],
      0.025,
    );
    const comp = calculateDistributingVsAccumulatingComparison(input, {
      compareType: "etfOnly",
      includeRealEstate: false,
    });
    expect(comp.familyWealthDifference).toBe(comp.distFamilyWealth - comp.accFamilyWealth);
    expect(comp.compareWealthDifference).toBe(comp.distCompareWealth - comp.accCompareWealth);
  });
});

describe("calculateOptimalDistributionSplit", () => {
  it("fills unused saver allowances first, splits remainder by ratio, and beats or matches equal split", () => {
    const beneficiaries = [
      { name: "Kind 1", allowance: 1000, ratio: 1 },
      { name: "Kind 2", allowance: 1000, ratio: 1 },
      { name: "Kind 3", allowance: 0, ratio: 1 },
    ];
    const split = calculateOptimalDistributionSplit({
      totalGross: 2000,
      beneficiaries,
      taxRate: 0.25,
    });

    expect(split.allocations[0].gross).toBeCloseTo(1000, 2);
    expect(split.allocations[1].gross).toBeCloseTo(1000, 2);
    expect(split.allocations[2].gross).toBeCloseTo(0, 2);
    expect(split.totalTax).toBe(0);
    expect(split.totalTax).toBeLessThanOrEqual(split.equalSplitTax);
    expect(split.taxSaving).toBeGreaterThan(0);

    const largerSplit = calculateOptimalDistributionSplit({
      totalGross: 5000,
      beneficiaries,
      taxRate: 0.25,
    });
    expect(largerSplit.allocations[0].gross).toBeCloseTo(2000, 2);
    expect(largerSplit.allocations[1].gross).toBeCloseTo(2000, 2);
    expect(largerSplit.allocations[2].gross).toBeCloseTo(1000, 2);
    expect(largerSplit.totalTax).toBeLessThanOrEqual(largerSplit.equalSplitTax);
  });
});

describe("Günstigerprüfung for beneficiaries (§ 32d Abs. 6 EStG)", () => {
  it("uses lower personal tax rate (14 %) instead of flat tax and caps at flat tax when above 25 %", () => {
    expect(
      calculateEffectiveDestinatarTaxRate({
        flatTaxRate: 0.26375,
        personalTaxRate: 0.14,
        useGuenstigerpruefung: true,
      }),
    ).toBeCloseTo(0.14, 6);

    expect(
      calculateEffectiveDestinatarTaxRate({
        flatTaxRate: 0.26375,
        personalTaxRate: 0.42,
        useGuenstigerpruefung: true,
      }),
    ).toBeCloseTo(0.26375, 6);

    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        annualDistribution: "11000",
        destinatarCount: "1",
        destinatarSaverAllowance: "1000",
        destinatarTaxRate: "26.375",
      },
      false,
      true,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);

    const flatSim = calculateProjection(
      createProjectionInput(
        validation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        false,
      ),
    );
    const lowPersonalSim = calculateProjection(
      createProjectionInput(
        validation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        false,
        false,
        false,
        false,
        [],
        false,
        false,
        1,
        true,
        [],
        "linear",
        [],
        0,
        [],
        true,
        0.14,
      ),
    );
    const highPersonalSim = calculateProjection(
      createProjectionInput(
        validation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        false,
        false,
        false,
        false,
        [],
        false,
        false,
        1,
        true,
        [],
        "linear",
        [],
        0,
        [],
        true,
        0.42,
      ),
    );

    expect(lowPersonalSim.rows[1].distributionTax).toBeCloseTo(10000 * 0.14, 2);
    expect(lowPersonalSim.rows[1].distributionTax).toBeLessThan(flatSim.rows[1].distributionTax);
    expect(highPersonalSim.rows[1].distributionTax).toBeCloseTo(flatSim.rows[1].distributionTax, 2);
  });
});

describe("10-year gift tax allowance renewal (§ 14 ErbStG)", () => {
  it("aggregates two gifts 5 years apart and charges tax on the sum minus prior tax", () => {
    const gifts = calculateGiftTaxWith10YearAggregation({
      gifts: [
        { year: 0, amount: 450000 },
        { year: 5, amount: 100000 },
      ],
      allowance: 400000,
      taxClass: "I",
    });

    // Year 0: 50,000 taxable @ 7 % = 3,500
    expect(gifts[0].taxPaid).toBeCloseTo(3500, 2);
    // Year 5: sum = 550,000 -> 150,000 taxable @ 11 % = 16,500 minus 3,500 = 13,000
    expect(gifts[1].totalIn10YrWindow).toBe(550000);
    expect(gifts[1].taxPaid).toBeCloseTo(13000, 2);
  });

  it("renews the full allowance when two gifts are 11 years apart", () => {
    const gifts = calculateGiftTaxWith10YearAggregation({
      gifts: [
        { year: 0, amount: 400000 },
        { year: 11, amount: 400000 },
      ],
      allowance: 400000,
      taxClass: "I",
    });

    expect(gifts[0].taxPaid).toBe(0);
    expect(gifts[1].totalIn10YrWindow).toBe(400000);
    expect(gifts[1].taxPaid).toBe(0);

    const plan = suggest10YearEndowmentPlan({
      projectionYears: 30,
      allowance: 400000,
      donorCount: 1,
    });
    expect(plan).toEqual([
      { year: 11, amount: 400000 },
      { year: 22, amount: 400000 },
    ]);
  });
});

describe("acquisition-related production costs (§ 6 Abs. 1 Nr. 1a EStG)", () => {
  it("moves 16 % maintenance in year 2 to the depreciation base", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "600000",
        loanAmount: "0",
        buildingValue: "200000",
        landValue: "100000",
        realEstateTaxRate: "0",
        depreciationRate: "2",
        projectionYears: "5",
      },
      true,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      true,
      false,
      false,
      false,
      [{ year: 2, amount: 32000, type: "full", spreadYears: 1 }], // 16 % of 200,000
    );
    const result = calculateProjection(input);

    expect(result.acquisitionMaintenanceExceeded).toBe(true);
    expect(result.acquisitionMaintenanceExcessAmount).toBeCloseTo(2000, 2);
    expect(result.rows[2].guvMaintenanceFullDeduction).toBe(0);
    expect(result.rows[2].guvMaintenanceAfaAddition).toBeCloseTo(32000, 2);
    expect(result.rows[2].guvDepreciation).toBeCloseTo((200000 + 32000) * 0.02, 2);
    expect(result.rows[2].compareMaintenanceFullDeduction).toBe(0);
    expect(result.rows[2].compareMaintenanceAfaAddition).toBeCloseTo(32000, 2);
  });

  it("keeps immediate deduction for 14 % maintenance in year 2", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "600000",
        loanAmount: "0",
        buildingValue: "200000",
        landValue: "100000",
        realEstateTaxRate: "0",
        depreciationRate: "2",
        projectionYears: "5",
      },
      true,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      true,
      false,
      false,
      false,
      [{ year: 2, amount: 28000, type: "full", spreadYears: 1 }], // 14 % of 200,000
    );
    const result = calculateProjection(input);

    expect(result.acquisitionMaintenanceExceeded).toBe(false);
    expect(result.acquisitionMaintenanceExcessAmount).toBe(0);
    expect(result.rows[2].guvMaintenanceFullDeduction).toBeCloseTo(28000, 2);
    expect(result.rows[2].guvMaintenanceAfaAddition).toBe(0);
    expect(result.rows[2].guvDepreciation).toBeCloseTo(200000 * 0.02, 2);
  });
});

describe("direct shares in the foundation (§ 8b KStG / § 9 Nr. 2a GewStG)", () => {
  it("applies 95 % exemption on capital gains and taxes dividends < 10 % fully", () => {
    // Gain of 100,000 -> only 5,000 taxable @ 15.825 % = 791.25
    const gainTax = calculateDirectShareTaxes({
      dividendGross: 0,
      capitalGainGross: 100000,
      holdingPercent: 1,
      gewerbesteuerRate: 0,
    });
    expect(gainTax.gainKst).toBeCloseTo(100000 * 0.05 * 0.15825, 2);

    // Dividend of 10,000 from 5 % holding -> 100 % taxable for KSt AND GewSt
    const smallHoldingDiv = calculateDirectShareTaxes({
      dividendGross: 10000,
      capitalGainGross: 0,
      holdingPercent: 5,
      gewerbesteuerRate: 0.14,
    });
    expect(smallHoldingDiv.dividendKst).toBeCloseTo(10000 * 0.15825, 2);
    expect(smallHoldingDiv.dividendGewSt).toBeCloseTo(10000 * 0.14, 2);

    // Dividend of 10,000 from 12 % holding -> 95 % exempt for KSt, 100 % taxable for GewSt (< 15 %)
    const midHoldingDiv = calculateDirectShareTaxes({
      dividendGross: 10000,
      capitalGainGross: 0,
      holdingPercent: 12,
      gewerbesteuerRate: 0.14,
    });
    expect(midHoldingDiv.dividendKst).toBeCloseTo(10000 * 0.05 * 0.15825, 2);
    expect(midHoldingDiv.dividendGewSt).toBeCloseTo(10000 * 0.14, 2);

    // Dividend of 10,000 from 15 % holding -> 95 % exempt for both KSt and GewSt
    const largeHoldingDiv = calculateDirectShareTaxes({
      dividendGross: 10000,
      capitalGainGross: 0,
      holdingPercent: 15,
      gewerbesteuerRate: 0.14,
    });
    expect(largeHoldingDiv.dividendKst).toBeCloseTo(10000 * 0.05 * 0.15825, 2);
    expect(largeHoldingDiv.dividendGewSt).toBeCloseTo(10000 * 0.05 * 0.14, 2);
  });
});

describe("calculateBestPropertySaleYear", () => {
  it("computes wealth after sale for each year, finds best years, and applies 0 private tax after year 10", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "600000",
        loanAmount: "0",
        buildingValue: "300000",
        landValue: "100000",
        projectionYears: "15",
      },
      true,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      true,
    );
    const result = calculateProjection(input);
    const analysis = calculateBestPropertySaleYear(result);

    expect(analysis).not.toBeNull();
    expect(analysis.yearlySales).toHaveLength(15);
    expect(analysis.yearlySales[9].isPrivateTaxFree).toBe(false); // Year 10
    expect(analysis.yearlySales[10].isPrivateTaxFree).toBe(true); // Year 11
    expect(analysis.yearlySales[10].privateSaleTax).toBe(0);
    expect(analysis.bestFoundationYear.year).toBeGreaterThanOrEqual(1);
    expect(analysis.bestPrivateYear.year).toBeGreaterThanOrEqual(11);
  });
});

describe("Sonder-AfA for new rental housing (§ 7b EStG)", () => {
  it("adds 5 % special depreciation for years 1 to 4, stops in year 5, and blocks buildings above 5,200 €/m²", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "1000000",
        loanAmount: "0",
        buildingValue: "450000", // 4,500 €/m² at 100 m² -> eligible, base capped at 4,000 €/m² = 400,000 €
        landValue: "100000",
        realEstateTaxRate: "0",
        depreciationRate: "3",
        projectionYears: "6",
      },
      true,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      true,
      false,
      false,
      false,
      [],
      false,
      false,
      1,
      true,
      [],
      "linear",
      [],
      0,
      [],
      false,
      null,
      null,
      { enabled: true, livingAreaSqm: 100 },
    );
    const result = calculateProjection(input);

    // Normal AfA = 450,000 * 3% = 13,500; Sonder-AfA = 400,000 * 5% = 20,000 -> total 33,500 in years 1..4
    for (let y = 1; y <= 4; y += 1) {
      expect(result.rows[y].guvDepreciation).toBeCloseTo(33500, 2);
    }
    // Year 5: only normal AfA = 13,500
    expect(result.rows[5].guvDepreciation).toBeCloseTo(13500, 2);

    // Above 5,200 €/m² cost limit -> 0 Sonder-AfA
    expect(
      calculateSonderAfa7b({
        enabled: true,
        livingAreaSqm: 100,
        buildingValue: 530000, // 5,300 €/m² > 5,200 €/m²
        ownershipYear: 1,
        remainingValue: 530000,
      }),
    ).toBe(0);
  });
});

describe("findBreakEvenGoalSeek", () => {
  it("finds minimum initialCapital for break-even in targetYear and returns not found when unreachable", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        loanAmount: "0",
        annualAdminCost: "1000",
        foundationSetupCost: "2000",
        etfReturnRate: "8",
        projectionYears: "25",
      },
      false,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption("children"),
      false,
      taxValidation.parsedSteps,
      false,
    );

    const seek = findBreakEvenGoalSeek(input, {
      targetYear: 25,
      parameter: "initialCapital",
      compareType: "etfOnly",
      includeRealEstate: false,
      minValue: 50_000,
      maxValue: 400_000,
    });
    expect(seek.found).toBe(true);
    expect(seek.value).toBeGreaterThan(50_000);
    expect(seek.value).toBeLessThanOrEqual(400_000);

    // Found value achieves break-even in year 25, whereas 1 % lower does not
    const atFound = calculateProjection({ ...input, initialCapital: seek.value });
    expect(atFound.rows[25].foundationWealth + atFound.rows[25].personAssetPosition).toBeGreaterThanOrEqual(
      atFound.rows[25].etfOnlyWealth - 1e-2,
    );

    const belowFound = calculateProjection({ ...input, initialCapital: seek.value * 0.99 });
    expect(belowFound.rows[25].foundationWealth + belowFound.rows[25].personAssetPosition).toBeLessThan(
      belowFound.rows[25].etfOnlyWealth,
    );

    // Impossible range returns found: false
    const unreachable = findBreakEvenGoalSeek(input, {
      targetYear: 1,
      parameter: "initialCapital",
      compareType: "etfOnly",
      includeRealEstate: false,
      minValue: 10_000,
      maxValue: 50_000,
    });
    expect(unreachable.found).toBe(false);
    expect(unreachable.value).toBeNull();
  });
});

describe("Priority 3 real-estate and cost features", () => {
  it("computes 4 % depreciation for 25-year remaining useful life and uses standard rate when empty/0", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "600000",
        loanAmount: "0",
        buildingValue: "200000",
        landValue: "100000",
        realEstateTaxRate: "0",
        depreciationRate: "2",
        projectionYears: "5",
      },
      true,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);

    const standardSim = calculateProjection(
      createProjectionInput(
        validation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        true,
      ),
    );
    expect(standardSim.rows[1].guvDepreciation).toBeCloseTo(4000, 2); // 2 %

    const shorterSim = calculateProjection(
      createProjectionInput(
        validation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        true,
        false,
        false,
        false,
        [],
        false,
        false,
        1,
        true,
        [],
        "linear",
        [],
        0,
        [],
        false,
        null,
        null,
        null,
        { remainingUsefulLifeYears: 25 },
      ),
    );
    expect(shorterSim.rows[1].guvDepreciation).toBeCloseTo(8000, 2); // 4 %
  });

  it("excludes inventory from Grunderwerbsteuer, depreciates it separately, and matches base at 0", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "600000",
        loanAmount: "0",
        buildingValue: "200000",
        landValue: "100000",
        realEstateTaxRate: "5",
        depreciationRate: "2",
        projectionYears: "5",
      },
      true,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);

    const baseSim = calculateProjection(
      createProjectionInput(
        validation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        true,
      ),
    );
    const invSim = calculateProjection(
      createProjectionInput(
        validation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        true,
        false,
        false,
        false,
        [],
        false,
        false,
        1,
        true,
        [],
        "linear",
        [],
        0,
        [],
        false,
        null,
        null,
        null,
        { inventoryValue: 20000, inventoryUsefulLifeYears: 10 },
      ),
    );

    expect(invSim.realEstateTax).toBeCloseTo(baseSim.realEstateTax, 2); // GrESt unchanged
    expect(invSim.rows[1].guvDepreciation).toBeCloseTo(
      baseSim.rows[1].guvDepreciation + 2000,
      2,
    );
  });

  it("deducts running property costs from net rent and taxable income", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "600000",
        loanAmount: "0",
        buildingValue: "200000",
        landValue: "100000",
        monthlyRent: "2000",
        inflationRate: "0",
        projectionYears: "3",
      },
      true,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);

    const baseSim = calculateProjection(
      createProjectionInput(
        validation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        true,
      ),
    );
    const costSim = calculateProjection(
      createProjectionInput(
        validation.input,
        getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
        false,
        taxValidation.parsedSteps,
        true,
        false,
        false,
        false,
        [],
        false,
        false,
        1,
        true,
        [],
        "linear",
        [],
        0,
        [],
        false,
        null,
        null,
        null,
        { annualRunningPropertyCost: 1200 },
      ),
    );

    expect(costSim.rows[1].guvRunningPropertyCost).toBeCloseTo(1200, 2);
    expect(costSim.rows[1].foundationCashFlow).toBeCloseTo(
      baseSim.rows[1].foundationCashFlow - 1200,
      2,
    );
    expect(costSim.rows[1].guvResult).toBeCloseTo(baseSim.rows[1].guvResult - 1200, 2);
  });

  it("compares ETF cost ratios and gives 0 difference when equal", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        etfCostRatio: "0.5",
        projectionYears: "15",
      },
      false,
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
    );

    const equalComp = calculateEtfCostComparison(input, {
      comparisonCostRatio: 0.005,
      compareType: "etfOnly",
      includeRealEstate: false,
    });
    expect(equalComp.familyWealthDifference).toBeCloseTo(0, 2);
    expect(equalComp.costDifference).toBeCloseTo(0, 2);

    const cheaperComp = calculateEtfCostComparison(input, {
      comparisonCostRatio: 0.001,
      compareType: "etfOnly",
      includeRealEstate: false,
    });
    expect(cheaperComp.familyWealthDifference).toBeGreaterThan(0);
    expect(cheaperComp.comparisonTotalCost).toBeLessThan(cheaperComp.baseTotalCost);
  });
});

describe("calculateRefinancingBreakEven", () => {
  it("finds the payback year for a lower refinancing rate with prepayment penalty", () => {
    const res = calculateRefinancingBreakEven({
      remainingPrincipal: 200_000,
      currentRate: 0.05,
      newRate: 0.03,
      remainingYears: 10,
      prepaymentPenalty: 5_000,
    });

    expect(res.paysBack).toBe(true);
    expect(res.paybackYear).toBeGreaterThanOrEqual(1);
    expect(res.paybackYear).toBeLessThanOrEqual(3);
    expect(res.interestSavings).toBeGreaterThan(5_000);
    expect(res.netSavings).toBeCloseTo(res.interestSavings - 5_000, 2);
  });

  it("reports no payback when new rate equals or exceeds current rate", () => {
    const res = calculateRefinancingBreakEven({
      remainingPrincipal: 200_000,
      currentRate: 0.04,
      newRate: 0.04,
      remainingYears: 10,
      prepaymentPenalty: 3_000,
    });

    expect(res.paysBack).toBe(false);
    expect(res.paybackYear).toBeNull();
    expect(res.netSavings).toBeLessThanOrEqual(0);
  });
});

describe("calculateLocationComparison", () => {
  it("ranks lower trade tax multiplier and transfer tax locations with higher wealth", () => {
    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        initialCapital: "600000",
        buildingValue: "400000",
        landValue: "100000",
        monthlyRent: "2500",
        projectionYears: "15",
      },
      true,
    );
    const validation = validateFormValues(effective, true);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      true,
      taxValidation.parsedSteps,
      true,
    );

    const res = calculateLocationComparison(
      input,
      [
        { label: "Niedrigsteuer", gewStMultiplier: 2.0, bundeslandName: "Bayern" },
        { label: "Hochsteuer", gewStMultiplier: 4.9, bundeslandName: "Nordrhein-Westfalen" },
      ],
      { compareType: "etf", includeRealEstate: true },
    );

    expect(res.rows).toHaveLength(2);
    expect(res.rows[0].familyWealth).toBeGreaterThan(res.rows[1].familyWealth);
    expect(res.bestLocation?.label).toBe("Niedrigsteuer");
  });
});

describe("calculateErbersatzTimingAnalysis", () => {
  it("lowers Erbersatzsteuer when extra distributions occur before the 30-year trigger", () => {
    const effective = getEffectiveFormValues(
      { ...DEFAULT_FORM_VALUES, initialCapital: "2000000", projectionYears: "35" },
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
    );

    const res = calculateErbersatzTimingAnalysis(input, {
      extraDistributionPerYear: 40_000,
      windowYears: 5,
    });

    expect(res.baseErbersatz).toBeGreaterThan(0);
    expect(res.boostErbersatz).toBeLessThan(res.baseErbersatz);
    expect(res.erbersatzSavings).toBeGreaterThan(0);
    expect(res.additionalDistributionTax).toBeGreaterThan(0);
    expect(res.netFamilyAdvantage).toBeCloseTo(res.boostFamilyWealth - res.baseFamilyWealth, 2);
  });
});

describe("calculateLoanToEndowmentRatioAnalysis", () => {
  it("evaluates 0% to 100% loan ratios and identifies optimal ratio with no gift tax at 100% loan", () => {
    const effective = getEffectiveFormValues(
      { ...DEFAULT_FORM_VALUES, initialCapital: "1000000", loanAmount: "0", projectionYears: "15" },
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
    );

    const res = calculateLoanToEndowmentRatioAnalysis(input, { totalCapital: 1_000_000 });

    expect(res.entries).toHaveLength(11);
    expect(res.entries[0].loanRatioPct).toBe(0);
    expect(res.entries[0].loanAmount).toBe(0);
    expect(res.entries[0].giftTax).toBeGreaterThan(0);
    expect(res.entries[10].loanRatioPct).toBe(100);
    expect(res.entries[10].endowmentAmount).toBe(0);
    expect(res.entries[10].giftTax).toBe(0);
    const maxWealth = Math.max(...res.entries.map((e) => e.totalFamilyWealth));
    expect(res.bestEntry.totalFamilyWealth).toBeCloseTo(maxWealth, 2);
  });
});

describe("calculateYearlyRent (rent indexation & stepped rent)", () => {
  it("computes growth, index, and stepped rent models and matches baseline for growth", () => {
    const base = calculateYearlyRent({
      baseMonthlyRent: 2_000,
      year: 5,
      rentModel: "growth",
      inflationRate: 0.02,
    });
    expect(base).toBeCloseTo(24_000 * Math.pow(1.02, 4), 2);

    const indexed = calculateYearlyRent({
      baseMonthlyRent: 2_000,
      year: 5,
      rentModel: "index",
      inflationRate: 0.03,
    });
    expect(indexed).toBeCloseTo(24_000 * Math.pow(1.03, 4), 2);

    const stepped = calculateYearlyRent({
      baseMonthlyRent: 2_000,
      year: 6,
      rentModel: "stepped",
      rentSteps: [
        { year: 3, monthlyRent: 2_200 },
        { year: 6, monthlyRent: 2_500 },
      ],
    });
    expect(stepped).toBe(30_000);
  });
});

describe("calculateUsufructValue & projection with usufruct (§ 14 BewG)", () => {
  it("calculates capitalized usufruct for donor age and reduces gift tax in projection", () => {
    const u = calculateUsufructValue({
      donorAge: 60,
      annualYield: 20_000,
      giftValue: 1_000_000,
    });
    expect(u.multiplier).toBeCloseTo(12.7, 2);
    expect(u.capitalizedValue).toBeCloseTo(254_000, 2);
    expect(u.netGiftValue).toBeCloseTo(746_000, 2);

    const effective = getEffectiveFormValues(
      { ...DEFAULT_FORM_VALUES, initialCapital: "1000000", projectionYears: "15" },
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const baseInput = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
    );

    const baseSim = calculateProjection(baseInput);
    const usufructSim = calculateProjection({
      ...baseInput,
      usufruct: { enabled: true, donorAge: 60, annualYield: 20_000 },
    });

    expect(usufructSim.giftTax).toBeLessThan(baseSim.giftTax);
  });
});

describe("calculateCostDetailsBreakdown & projection costDetails", () => {
  it("matches single-value scenario when cost details sum equals setup and admin costs", () => {
    const breakdown = calculateCostDetailsBreakdown({
      notary: 3_000,
      supervisoryAuthority: 1_500,
      taxAdviser: 2_500,
      annualAccounts: 1_500,
      bankFees: 500,
      costInflationRate: 0.02,
      years: 10,
    });
    expect(breakdown.setupTotal).toBe(4_500);
    expect(breakdown.annualBaseTotal).toBe(4_500);
    expect(breakdown.items).toHaveLength(5);

    const effective = getEffectiveFormValues(
      {
        ...DEFAULT_FORM_VALUES,
        foundationSetupCost: "4500",
        annualAdminCost: "4500",
        inflationRate: "2.0",
        projectionYears: "10",
      },
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const baseInput = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
    );

    const singleSim = calculateProjection(baseInput);
    const detailedSim = calculateProjection({
      ...baseInput,
      costDetails: {
        enabled: true,
        notary: 3_000,
        supervisoryAuthority: 1_500,
        taxAdviser: 2_500,
        annualAccounts: 1_500,
        bankFees: 500,
        costInflationRate: 0.02,
      },
    });

    expect(detailedSim.rows[9].foundationWealth).toBeCloseTo(singleSim.rows[9].foundationWealth, 2);
  });
});

describe("calculateCashReserveAnalysis", () => {
  it("calculates reserve amount, taxed interest, and matches baseline at 0 months", () => {
    const effective = getEffectiveFormValues(
      { ...DEFAULT_FORM_VALUES, annualAdminCost: "6000", projectionYears: "15" },
      false,
    );
    const validation = validateFormValues(effective, false);
    const taxValidation = validatePersonalTaxSteps(DEFAULT_PERSONAL_TAX_STEPS);
    const input = createProjectionInput(
      validation.input,
      getRelationshipOption(DEFAULT_RELATIONSHIP_ID),
      false,
      taxValidation.parsedSteps,
      false,
    );

    const zeroReserve = calculateCashReserveAnalysis(input, {
      cashReserveMonths: 0,
      cashReserveInterestRate: 0.02,
    });
    expect(zeroReserve.reserveAmount).toBe(0);
    expect(zeroReserve.reserveFamilyWealth).toBeCloseTo(zeroReserve.baseFamilyWealth, 2);

    const sixMonths = calculateCashReserveAnalysis(input, {
      cashReserveMonths: 6,
      cashReserveInterestRate: 0.02,
    });
    expect(sixMonths.reserveAmount).toBeCloseTo(3_000, 2);
    expect(sixMonths.annualGrossInterest).toBeCloseTo(60, 2);
    expect(sixMonths.annualInterestTax).toBeGreaterThan(0);
    expect(sixMonths.annualNetInterest).toBeLessThan(sixMonths.annualGrossInterest);
  });
});

describe("Vacancy and rent loss", () => {
  it("reduces rent by 5% for 5% vacancy and matches baseline at 0%", () => {
    const fullRent = calculateYearlyRent({
      baseMonthlyRent: 2_000,
      year: 1,
      rentModel: "growth",
      vacancyRate: 0,
    });
    const vacantRent = calculateYearlyRent({
      baseMonthlyRent: 2_000,
      year: 1,
      rentModel: "growth",
      vacancyRate: 0.05,
    });
    expect(fullRent).toBe(24_000);
    expect(vacantRent).toBeCloseTo(fullRent * 0.95, 2);
  });
});

describe("calculateSolarSystemAnalysis (§ 3 Nr. 72 EStG)", () => {
  it("treats yield as tax-free up to 30 kWp and warns when exceeding limit", () => {
    const withinLimit = calculateSolarSystemAnalysis({
      cost: 15_000,
      annualYield: 1_800,
      usefulLifeYears: 20,
      capacityKwp: 10,
    });
    expect(withinLimit.isTaxFree).toBe(true);
    expect(withinLimit.warning).toBeNull();
    expect(withinLimit.annualTax).toBe(0);
    expect(withinLimit.annualNetYield).toBe(1_800);

    const aboveLimit = calculateSolarSystemAnalysis({
      cost: 45_000,
      annualYield: 5_000,
      usefulLifeYears: 20,
      capacityKwp: 35,
    });
    expect(aboveLimit.isTaxFree).toBe(false);
    expect(aboveLimit.warning).toBeTruthy();
    expect(aboveLimit.annualTax).toBeGreaterThan(0);
  });
});

describe("calculateBusinessAssetRelief (§§ 13a/13b ErbStG)", () => {
  it("calculates 85% relief and applies clawback tax when holding period fails", () => {
    const withRelief = calculateBusinessAssetRelief({
      businessAssetValue: 2_000_000,
      reliefOption: "85",
      giftTaxAllowance: 100_000,
      giftTaxClass: "I",
      payrollFulfilled: true,
      holdingPeriodFulfilled: true,
    });
    expect(withRelief.exemptValue).toBe(1_700_000);
    expect(withRelief.initialGiftTax).toBeLessThan(withRelief.fullGiftTaxWithoutRelief);
    expect(withRelief.clawbackTax).toBe(0);

    const failedHolding = calculateBusinessAssetRelief({
      businessAssetValue: 2_000_000,
      reliefOption: "85",
      giftTaxAllowance: 100_000,
      giftTaxClass: "I",
      payrollFulfilled: true,
      holdingPeriodFulfilled: false,
    });
    expect(failedHolding.clawbackTax).toBeGreaterThan(0);
    expect(failedHolding.effectiveGiftTax).toBeCloseTo(withRelief.fullGiftTaxWithoutRelief, 2);
  });
});

describe("calculateListedBuildingAfa7i (§ 7i EStG)", () => {
  it("applies 9% for years 1-8 and 7% for years 9-12 summing to 100% of modernization cost", () => {
    const cost = 100_000;
    let total = 0;
    for (let y = 1; y <= 12; y += 1) {
      const dep = calculateListedBuildingAfa7i({ modernizationCost: cost, year: y });
      if (y <= 8) {
        expect(dep).toBeCloseTo(9_000, 2);
      } else {
        expect(dep).toBeCloseTo(7_000, 2);
      }
      total += dep;
    }
    expect(total).toBeCloseTo(cost, 2);
    expect(calculateListedBuildingAfa7i({ modernizationCost: cost, year: 13 })).toBe(0);
  });
});



