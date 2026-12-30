import {
  DEFAULT_FORM_VALUES,
  DEFAULT_PERSONAL_TAX_STEPS,
  DEFAULT_RELATIONSHIP_ID,
  getEffectiveFormValues,
} from "./constants";
import {
  validateFormValues,
  validateLoanInterestSteps,
  validateMaintenanceEvents,
  validatePersonalTaxSteps,
} from "./validation";

/**
 * @param {Record<string, any>} [rawConfig]
 */
export function normalizeConfig(rawConfig = {}) {
  /** @type {Record<string, any>} */
  const safeConfig = rawConfig && typeof rawConfig === "object" ? rawConfig : {};
  const personalTaxSteps = Array.isArray(safeConfig.personalTaxSteps)
    ? safeConfig.personalTaxSteps
    : DEFAULT_PERSONAL_TAX_STEPS;
  const loanInterestSteps = Array.isArray(safeConfig.loanInterestSteps)
    ? safeConfig.loanInterestSteps
    : [];
  const maintenanceEvents = Array.isArray(safeConfig.maintenanceEvents)
    ? safeConfig.maintenanceEvents.map((evt) =>
        evt?.type === "afa" ? { ...evt, type: "spread", spreadYears: "5" } : evt,
      )
    : [];

  return {
    formValues: {
      ...DEFAULT_FORM_VALUES,
      ...(safeConfig.formValues && typeof safeConfig.formValues === "object"
        ? safeConfig.formValues
        : {}),
    },
    relationshipId: safeConfig.relationshipId ?? DEFAULT_RELATIONSHIP_ID,
    donorCount: safeConfig.donorCount === 2 ? 2 : 1,
    erbersatzInstallment: Boolean(safeConfig.erbersatzInstallment ?? true),
    churchTaxRate: [0, 8, 9].includes(Number(safeConfig.churchTaxRate))
      ? Number(safeConfig.churchTaxRate)
      : 0,
    surplusToRepayment: Boolean(safeConfig.surplusToRepayment ?? false),
    comparePaysRealEstateTax: Boolean(safeConfig.comparePaysRealEstateTax ?? false),
    bundesland: safeConfig.bundesland ?? null,
    personalTaxSteps,
    loanInterestSteps,
    selectedOverviewYear: safeConfig.selectedOverviewYear ?? "all",
    includeRealEstate: Boolean(safeConfig.includeRealEstate ?? false),
    includeDistributions: Boolean(safeConfig.includeDistributions ?? false),
    compareType: safeConfig.compareType ?? "rental",
    bulletLoan: Boolean(safeConfig.bulletLoan ?? false),
    bulletLoanShowReturn: Boolean(safeConfig.bulletLoanShowReturn ?? false),
    bulletLoanReinvest: Boolean(safeConfig.bulletLoanReinvest ?? false),
    lenderIsTenant: Boolean(safeConfig.lenderIsTenant ?? false),
    tenantRentFromExternalFunds: Boolean(safeConfig.tenantRentFromExternalFunds ?? false),
    founderPaysSetupCost: Boolean(safeConfig.founderPaysSetupCost ?? false),
    depreciationMethod: safeConfig.depreciationMethod === "degressive" ? "degressive" : "linear",
    etfType: safeConfig.etfType === "distributing" ? "distributing" : "accumulating",
    etfDistributionYield:
      safeConfig.etfDistributionYield !== undefined ? String(safeConfig.etfDistributionYield) : "2",
    useCustomDistributionSplit: Boolean(safeConfig.useCustomDistributionSplit ?? false),
    destinatarUseGuenstigerpruefung: Boolean(safeConfig.destinatarUseGuenstigerpruefung ?? false),
    destinatarPersonalTaxRate:
      safeConfig.destinatarPersonalTaxRate !== undefined
        ? String(safeConfig.destinatarPersonalTaxRate)
        : "14",
    includeDirectShares: Boolean(safeConfig.includeDirectShares ?? false),
    directShareAmount:
      safeConfig.directShareAmount !== undefined ? String(safeConfig.directShareAmount) : "100000",
    directShareDividendYield:
      safeConfig.directShareDividendYield !== undefined
        ? String(safeConfig.directShareDividendYield)
        : "3",
    directSharePriceGrowth:
      safeConfig.directSharePriceGrowth !== undefined
        ? String(safeConfig.directSharePriceGrowth)
        : "5",
    directShareHoldingPercent:
      safeConfig.directShareHoldingPercent !== undefined
        ? String(safeConfig.directShareHoldingPercent)
        : "10",
    includeSonderAfa7b: Boolean(safeConfig.includeSonderAfa7b ?? false),
    livingAreaSqm:
      safeConfig.livingAreaSqm !== undefined ? String(safeConfig.livingAreaSqm) : "100",
    remainingUsefulLifeYears:
      safeConfig.remainingUsefulLifeYears !== undefined
        ? String(safeConfig.remainingUsefulLifeYears)
        : "",
    inventoryValue:
      safeConfig.inventoryValue !== undefined ? String(safeConfig.inventoryValue) : "0",
    inventoryUsefulLifeYears:
      safeConfig.inventoryUsefulLifeYears !== undefined
        ? String(safeConfig.inventoryUsefulLifeYears)
        : "10",
    annualRunningPropertyCost:
      safeConfig.annualRunningPropertyCost !== undefined
        ? String(safeConfig.annualRunningPropertyCost)
        : "0",
    comparisonEtfCostRatio:
      safeConfig.comparisonEtfCostRatio !== undefined
        ? String(safeConfig.comparisonEtfCostRatio)
        : "0.2",
    destinatarProfiles: Array.isArray(safeConfig.destinatarProfiles)
      ? safeConfig.destinatarProfiles.map((p, idx) => ({
          name: typeof p?.name === "string" ? p.name : `Destinatär ${idx + 1}`,
          allowance: String(p?.allowance ?? "1000"),
          ratio: String(p?.ratio ?? "1"),
          personalTaxRate: p?.personalTaxRate !== undefined ? String(p.personalTaxRate) : "",
        }))
      : [],
    additionalEndowments: Array.isArray(safeConfig.additionalEndowments)
      ? safeConfig.additionalEndowments.map((item) => ({
          year: String(item?.year ?? "5"),
          amount: String(item?.amount ?? "50000"),
          donor: Number(item?.donor) === 2 ? 2 : 1,
        }))
      : [],
    maintenanceEvents,
  };
}

function validateNormalizedConfig(config) {
  const formValidation = validateFormValues(
    getEffectiveFormValues(
      config.formValues,
      config.includeRealEstate,
      config.includeDistributions,
    ),
    config.bulletLoan,
  );
  if (!formValidation.input) {
    return `Ungültige Formularwerte (${formValidation.invalidIds.join(", ")})`;
  }

  const taxValidation = validatePersonalTaxSteps(config.personalTaxSteps);
  if (!taxValidation.parsedSteps) {
    return "Ungültige Einkommensteuer-Stufen";
  }

  const loanInterestValidation = validateLoanInterestSteps(config.loanInterestSteps);
  if (!loanInterestValidation.parsedSteps) {
    return "Ungültige Darlehenszins-Stufen";
  }

  const maintenanceValidation = validateMaintenanceEvents(config.maintenanceEvents);
  if (maintenanceValidation.invalidIndices.length > 0) {
    return "Ungültige Instandhaltungsereignisse";
  }

  return null;
}

export function exportScenariosToJson(scenarios, currentConfig) {
  const payload = {
    version: 2,
    current: normalizeConfig(currentConfig),
    scenarios: (Array.isArray(scenarios) ? scenarios : []).map((scenario) => ({
      name: String(scenario.name).trim(),
      config: normalizeConfig(scenario.config),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedScenariosJson(jsonText) {
  if (typeof jsonText !== "string" || jsonText.trim() === "") {
    return { error: "Die JSON-Datei ist leer.", scenarios: null, current: null };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { error: "Ungültiges JSON-Format.", scenarios: null, current: null };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      error: "Die JSON-Datei muss ein Konfigurationsobjekt enthalten.",
      scenarios: null,
      current: null,
    };
  }

  const rawScenarios = Array.isArray(parsed.scenarios)
    ? parsed.scenarios
    : typeof parsed.name === "string" && parsed.config && typeof parsed.config === "object"
      ? [{ name: parsed.name, config: parsed.config }]
      : [];

  const scenarios = [];
  for (const entry of rawScenarios) {
    if (!entry || typeof entry.name !== "string" || entry.name.trim() === "") {
      return {
        error: "Jedes Szenario benötigt einen gültigen Namen.",
        scenarios: null,
        current: null,
      };
    }
    const normalized = normalizeConfig(entry.config);
    const validationError = validateNormalizedConfig(normalized);
    if (validationError) {
      return {
        error: `Szenario "${entry.name.trim()}": ${validationError}.`,
        scenarios: null,
        current: null,
      };
    }
    scenarios.push({ name: entry.name.trim(), config: normalized });
  }

  let current = null;
  if (parsed.current && typeof parsed.current === "object") {
    const normalizedCurrent = normalizeConfig(parsed.current);
    const currentError = validateNormalizedConfig(normalizedCurrent);
    if (currentError) {
      return {
        error: `Aktuelle Konfiguration: ${currentError}.`,
        scenarios: null,
        current: null,
      };
    }
    current = normalizedCurrent;
  }

  if (scenarios.length === 0 && !current) {
    return {
      error: "Keine gültigen Szenarien in der JSON-Datei gefunden.",
      scenarios: null,
      current: null,
    };
  }

  return { error: null, scenarios, current };
}

function getCompareWealthForScenario(row, compareType, includeRealEstate) {
  if (!row) return 0;
  if (!includeRealEstate || compareType === "etfOnly") return row.etfOnlyWealth;
  if (compareType === "selfUse") return row.selfUseWealth;
  return row.compareWealth;
}

export function extractScenarioMetrics(projectionResult, compareType, includeRealEstate) {
  const rows = projectionResult?.rows ?? [];
  const lastRow = rows[rows.length - 1];
  const foundationWealth = lastRow?.foundationWealth ?? 0;
  const personAssetPosition = lastRow?.personAssetPosition ?? 0;
  const combinedWealth = foundationWealth + personAssetPosition;
  const compareWealth = getCompareWealthForScenario(lastRow, compareType, includeRealEstate);

  return {
    projectionYears: projectionResult?.input?.projectionYears ?? 0,
    giftTax: projectionResult?.giftTax ?? 0,
    foundationWealth,
    personAssetPosition,
    combinedWealth,
    compareWealth,
    outcomeDelta: combinedWealth - compareWealth,
  };
}

export function compareScenarioMetrics(activeMetrics, baselineMetrics) {
  return {
    giftTaxDelta: activeMetrics.giftTax - baselineMetrics.giftTax,
    foundationWealthDelta: activeMetrics.foundationWealth - baselineMetrics.foundationWealth,
    personAssetPositionDelta:
      activeMetrics.personAssetPosition - baselineMetrics.personAssetPosition,
    combinedWealthDelta: activeMetrics.combinedWealth - baselineMetrics.combinedWealth,
    outcomeDeltaDiff: activeMetrics.outcomeDelta - baselineMetrics.outcomeDelta,
  };
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(encoded) {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLength));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeConfigToHash(config) {
  const normalized = normalizeConfig(config);
  return `#config=${toBase64Url(JSON.stringify(normalized))}`;
}

export function decodeConfigFromHash(hash) {
  if (typeof hash !== "string" || !hash.trim()) return null;
  const cleaned = hash.startsWith("#") ? hash.slice(1) : hash;
  const params = new URLSearchParams(cleaned);
  const rawEncoded = params.get("config");
  if (!rawEncoded) return null;

  try {
    const json = fromBase64Url(rawEncoded);
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const normalized = normalizeConfig(parsed);
    if (validateNormalizedConfig(normalized)) return null;
    return normalized;
  } catch {
    return null;
  }
}

