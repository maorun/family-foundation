import { FIELD_DEFINITIONS, GEWERBESTEUER_MESSZAHL } from "./constants";

export function parseNumber(value) {
  if (value.trim() === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function validateFormValues(formValues, bulletLoan = false) {
  const invalidIds = [];
  const parsedValues = {};

  for (const field of FIELD_DEFINITIONS) {
    // For conditional fields where condition is not met, substitute the default value
    const useDefault = field.conditionalField === "bulletLoan" && !bulletLoan;
    const rawValue = useDefault ? String(field.defaultValue) : (formValues[field.id] ?? "");
    const parsedValue = parseNumber(rawValue);

    if (parsedValue === null) {
      if (!useDefault) invalidIds.push(field.id);
      continue;
    }

    if (parsedValue < field.min || (field.max !== undefined && parsedValue > field.max)) {
      if (!useDefault) invalidIds.push(field.id);
      continue;
    }

    if (field.integer && !Number.isInteger(parsedValue)) {
      if (!useDefault) invalidIds.push(field.id);
      continue;
    }

    parsedValues[field.id] = parsedValue;
  }

  if (invalidIds.length > 0) {
    return { invalidIds, input: null };
  }

  return {
    invalidIds,
    input: {
      initialCapital: parsedValues.initialCapital,
      foundationSetupCost: parsedValues.foundationSetupCost,
      annualAdminCost: parsedValues.annualAdminCost,
      loanAmount: parsedValues.loanAmount,
      loanInterestRate: parsedValues.loanInterestRate / 100,
      loanRepaymentRate: parsedValues.loanRepaymentRate / 100,
      loanTermYears: parsedValues.loanTermYears,
      buildingValue: parsedValues.buildingValue,
      landValue: parsedValues.landValue,
      realEstateTaxRate: parsedValues.realEstateTaxRate / 100,
      monthlyRent: parsedValues.monthlyRent,
      depreciationRate: parsedValues.depreciationRate / 100,
      propertyAppreciationRate: parsedValues.propertyAppreciationRate / 100,
      propertyExitYear: parsedValues.propertyExitYear,
      gewerbesteuerRate: (parsedValues.gewerbesteuerHebesatz / 100) * GEWERBESTEUER_MESSZAHL,
      etfReturnRate: parsedValues.etfReturnRate / 100,
      etfCostRatio: parsedValues.etfCostRatio / 100,
      etfBasisInterestRate: parsedValues.etfBasisInterestRate / 100,
      foundationEtfTaxRate: parsedValues.foundationEtfTaxRate / 100,
      foundationEtfPartialExemptionRate: parsedValues.foundationEtfPartialExemption / 100,
      privateEtfTaxRate: parsedValues.privateEtfTaxRate / 100,
      privateEtfPartialExemptionRate: parsedValues.privateEtfPartialExemption / 100,
      saverAllowance: parsedValues.saverAllowance,
      projectionYears: parsedValues.projectionYears,
      annualDistribution: parsedValues.annualDistribution,
      destinatarCount: parsedValues.destinatarCount,
      destinatarTaxRate: parsedValues.destinatarTaxRate / 100,
      destinatarSaverAllowance: parsedValues.destinatarSaverAllowance,
      inflationRate: parsedValues.inflationRate / 100,
      selfUseKfwLoanAmount: parsedValues.selfUseKfwLoanAmount,
      selfUseKfwLoanInterestRate: parsedValues.selfUseKfwLoanInterestRate / 100,
      selfUseKfwLoanTermYears: parsedValues.selfUseKfwLoanTermYears,
    },
  };
}

export function validatePersonalTaxSteps(steps) {
  if (!steps || steps.length === 0) {
    return { invalidIndices: [], parsedSteps: null };
  }

  const invalidIndices = [];
  const parsed = [];
  const fromYears = new Set();

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const fromYear = parseNumber(String(step.fromYear ?? ""));
    const rate = parseNumber(String(step.rate ?? ""));

    let valid = true;
    if (fromYear === null || !Number.isInteger(fromYear) || fromYear < 1) valid = false;
    if (rate === null || rate < 0 || rate > 100) valid = false;
    if (fromYear !== null && fromYears.has(fromYear)) valid = false;

    if (!valid) {
      invalidIndices.push(i);
    } else {
      fromYears.add(fromYear);
      parsed.push({ fromYear, rate: rate / 100 });
    }
  }

  if (invalidIndices.length > 0) {
    return { invalidIndices, parsedSteps: null };
  }

  parsed.sort((a, b) => a.fromYear - b.fromYear);
  return { invalidIndices: [], parsedSteps: parsed };
}

export function validateLoanInterestSteps(steps) {
  if (!steps || steps.length === 0) {
    return { invalidIndices: [], parsedSteps: [] };
  }

  const invalidIndices = [];
  const parsed = [];
  const fromYears = new Set();

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const fromYear = parseNumber(String(step.fromYear ?? ""));
    const rate = parseNumber(String(step.rate ?? ""));

    let valid = true;
    if (fromYear === null || !Number.isInteger(fromYear) || fromYear < 1) valid = false;
    if (rate === null || rate < 0 || rate > 100) valid = false;
    if (fromYear !== null && fromYears.has(fromYear)) valid = false;

    if (!valid) {
      invalidIndices.push(i);
    } else {
      fromYears.add(fromYear);
      parsed.push({ fromYear, rate: rate / 100 });
    }
  }

  if (invalidIndices.length > 0) {
    return { invalidIndices, parsedSteps: null };
  }

  parsed.sort((a, b) => a.fromYear - b.fromYear);
  return { invalidIndices: [], parsedSteps: parsed };
}

export function validateMaintenanceEvents(events) {
  if (!events || events.length === 0) {
    return { invalidIndices: [], parsedEvents: [] };
  }

  const invalidIndices = [];
  const parsed = [];

  for (let i = 0; i < events.length; i++) {
    const evt = events[i];
    const year = parseNumber(String(evt.year ?? ""));
    const amount = parseNumber(String(evt.amount ?? ""));

    let valid = true;
    if (year === null || !Number.isInteger(year) || year < 1) valid = false;
    if (amount === null || amount < 0.01) valid = false;
    if (evt.type !== "full" && evt.type !== "spread") valid = false;

    let spreadYears = 5;
    if (evt.type === "spread") {
      const sy = parseNumber(String(evt.spreadYears ?? "5"));
      if (sy === null || !Number.isInteger(sy) || sy < 1 || sy > 5) valid = false;
      else spreadYears = sy;
    }

    if (!valid) {
      invalidIndices.push(i);
    } else {
      parsed.push({ year, amount, type: evt.type, spreadYears });
    }
  }

  return { invalidIndices, parsedEvents: parsed };
}

export function validateAdditionalEndowments(endowments) {
  if (!Array.isArray(endowments) || endowments.length === 0) {
    return { invalidIndices: [], parsedEndowments: [] };
  }

  const invalidIndices = [];
  const parsed = [];

  for (let i = 0; i < endowments.length; i++) {
    const item = endowments[i];
    const year = parseNumber(String(item?.year ?? ""));
    const amount = parseNumber(String(item?.amount ?? ""));
    const donorNum = Number(item?.donor ?? 1);

    let valid = true;
    if (year === null || !Number.isInteger(year) || year < 1 || year > 50) valid = false;
    if (amount === null || amount < 0.01) valid = false;
    if (donorNum !== 1 && donorNum !== 2) valid = false;

    if (!valid) {
      invalidIndices.push(i);
    } else {
      parsed.push({ year, amount, donor: donorNum === 2 ? 2 : 1 });
    }
  }

  return { invalidIndices, parsedEndowments: parsed };
}

export function validateDestinatarProfiles(profiles) {
  if (!Array.isArray(profiles) || profiles.length === 0) {
    return { invalidIndices: [], parsedProfiles: [] };
  }

  const invalidIndices = [];
  const parsed = [];

  for (let i = 0; i < profiles.length; i++) {
    const item = profiles[i];
    const allowance = parseNumber(String(item?.allowance ?? "1000"));
    const ratio = parseNumber(String(item?.ratio ?? "1"));
    const rawPersonalRate = String(item?.personalTaxRate ?? "").trim();
    const parsedPersonalRate = rawPersonalRate === "" ? null : parseNumber(rawPersonalRate);

    let valid = true;
    if (allowance === null || allowance < 0) valid = false;
    if (ratio === null || ratio < 0) valid = false;
    if (rawPersonalRate !== "" && (parsedPersonalRate === null || parsedPersonalRate < 0 || parsedPersonalRate > 100)) {
      valid = false;
    }

    if (!valid) {
      invalidIndices.push(i);
    } else {
      parsed.push({
        name: typeof item?.name === "string" && item.name.trim() ? item.name.trim() : `Destinatär ${i + 1}`,
        allowance,
        ratio,
        personalTaxRate: parsedPersonalRate !== null ? parsedPersonalRate / 100 : null,
      });
    }
  }

  return { invalidIndices, parsedProfiles: parsed };
}

export function createProjectionInput(
  validatedInput,
  relationship,
  surplusToRepayment,
  personalTaxSteps,
  comparePaysRealEstateTax,
  bulletLoan = false,
  lenderIsTenant = false,
  tenantRentFromExternalFunds = false,
  maintenanceEvents = [],
  bulletLoanReinvest = false,
  founderPaysSetupCost = false,
  donorCount = 1,
  erbersatzInstallment = true,
  loanInterestSteps = [],
  depreciationMethod = "linear",
  additionalEndowments = [],
  etfDistributionYield = 0,
  destinatarProfiles = [],
  destinatarUseGuenstigerpruefung = false,
  destinatarPersonalTaxRate = null,
  directSharePortfolio = null,
  sonderAfa7b = null,
  extraOptions = {},
) {
  return {
    ...validatedInput,
    ...extraOptions,
    giftTaxClass: relationship.taxClass,
    giftTaxAllowance: relationship.giftTaxAllowance,
    donorCount,
    erbersatzInstallment,
    surplusToRepayment,
    personalTaxSteps,
    comparePaysRealEstateTax,
    bulletLoan,
    lenderIsTenant,
    tenantRentFromExternalFunds,
    maintenanceEvents,
    bulletLoanReinvest,
    founderPaysSetupCost,
    loanInterestSteps,
    depreciationMethod,
    additionalEndowments,
    etfDistributionYield,
    destinatarProfiles,
    destinatarUseGuenstigerpruefung,
    destinatarPersonalTaxRate,
    directSharePortfolio,
    sonderAfa7b,
  };
}

const ALLOWED_QUERY_PARAM_KEYS = [
  "initialCapital",
  "etfReturnRate",
  "inflationRate",
  "etfBasisInterestRate",
  "saverAllowance",
];

/**
 * Parst und validiert erlaubte Startparameter aus URL-Query-Parametern.
 * Unbekannte Parameter sowie nicht-finite oder negative Werte werden verworfen;
 * `projectionYears` wird auf den Ganzzahlbereich 1..50 begrenzt.
 *
 * @param {string | URLSearchParams | null | undefined} search
 * @returns {{ formValues: Record<string, string>, source?: string }}
 */
export function parseQueryParams(search) {
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(search ?? "");
  /** @type {Record<string, string>} */
  const formValues = {};

  for (const key of ALLOWED_QUERY_PARAM_KEYS) {
    const raw = params.get(key);
    if (raw === null) continue;
    const parsed = parseNumber(raw);
    if (parsed !== null && parsed >= 0) {
      formValues[key] = String(parsed);
    }
  }

  const rawYears = params.get("projectionYears");
  if (rawYears !== null) {
    const parsedYears = parseNumber(rawYears);
    if (parsedYears !== null && parsedYears >= 0) {
      const clampedYears = Math.min(50, Math.max(1, Math.round(parsedYears)));
      formValues.projectionYears = String(clampedYears);
    }
  }

  const rawSource = params.get("source");
  const trimmedSource = rawSource ? rawSource.trim() : "";

  return trimmedSource ? { formValues, source: trimmedSource } : { formValues };
}
