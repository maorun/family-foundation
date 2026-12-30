"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./page.module.css";

import {
  BUNDESLAENDER,
  CHART_MAX_X_TICKS,
  CHART_MIN_VALUE_FLOOR,
  CHART_X_AXIS_LABEL_OFFSET,
  CHART_Y_TICK_COUNT,
  DEFAULT_FORM_VALUES,
  DEFAULT_PERSONAL_TAX_STEPS,
  DEFAULT_RELATIONSHIP_ID,
  DEFAULT_RESULT,
  DEGRESSIVE_AFA_RATE,
  DEPRECIATION_METHOD_OPTIONS,
  DISTRIBUTION_FIELD_IDS,
  ERBERSATZ_CHILD_ALLOWANCE,
  ERBERSATZ_CHILDREN,
  ERBERSATZ_CYCLE_YEARS,
  ERBERSATZ_TAX_CLASS,
  ETF_TYPE_OPTIONS,
  FIELD_DEFINITIONS,
  FOUNDATION_PRESETS,
  KST_COMBINED_RATE,
  KST_RATE,
  RELATIONSHIP_OPTIONS,
  SOLZ_ON_KST,
  adjustForInflation,
  calculateAbgeltungsteuerWithChurchTax,
  calculateBestPropertySaleYear,
  calculateBreakEvenYear,
  calculateBusinessAssetRelief,
  calculateCashReserveAnalysis,
  calculateCostDetailsBreakdown,
  calculateDistributingVsAccumulatingComparison,
  calculateErbersatzTimingAnalysis,
  calculateEtfCostComparison,
  calculateListedBuildingAfa7i,
  calculateLoanToEndowmentRatioAnalysis,
  calculateLocationComparison,
  calculateOptimalDistributionSplit,
  calculateProjection,
  calculateRefinancingBreakEven,
  calculateSensitivityMatrix2D,
  calculateSolarSystemAnalysis,
  calculateStructureCostVsTaxSavings,
  calculateTaxBreakdown,
  calculateUsufructValue,
  calculateYearlyRent,
  createProjectionInput,
  createSvgLinePath,
  findBreakEvenGoalSeek,
  findOptimalLoanInterestRate,
  formatCurrency,
  formatDecimalAsPercent,
  formatPercent,
  getEffectiveFormValues,
  getRelationshipOption,
  parseNumber,
  parseQueryParams,
  suggest10YearEndowmentPlan,
  validateAdditionalEndowments,
  validateDestinatarProfiles,
  validateFormValues,
  validateLoanInterestSteps,
  validateMaintenanceEvents,
  validatePersonalTaxSteps,
} from "./lib/projection";
import {
  buildProjectionCsv,
  buildSensitivityCsv,
} from "./lib/csv";
import {
  decodeConfigFromHash,
  encodeConfigToHash,
  exportScenariosToJson,
  extractScenarioMetrics,
  normalizeConfig,
  parseImportedScenariosJson,
} from "./lib/scenarios";
import ScenarioComparisonPanel from "./components/ScenarioComparisonPanel";
import ScenarioManager from "./components/ScenarioManager";
import SensitivityPanel from "./components/SensitivityPanel";
import StickyFooter from "./components/StickyFooter";
import SummaryCardsSection from "./components/SummaryCardsSection";
import TaxBreakdownPanel from "./components/TaxBreakdownPanel";
import WealthChartPanel from "./components/WealthChartPanel";

// v2 stores a versioned payload: { version, current, scenarios }.
const STORAGE_KEY_V2 = "familienstiftung-rechner-v2";
const STORAGE_VERSION = 2;

function calculateResultFromConfig(config) {
  const normalized = normalizeConfig(config);
  const validation = validateFormValues(
    getEffectiveFormValues(normalized.formValues, normalized.includeRealEstate, normalized.includeDistributions),
    normalized.bulletLoan,
  );
  const taxValidation = validatePersonalTaxSteps(normalized.personalTaxSteps);
  const loanInterestValidation = validateLoanInterestSteps(normalized.loanInterestSteps);
  const maintenanceValidation = validateMaintenanceEvents(normalized.maintenanceEvents);
  const endowmentsValidation = validateAdditionalEndowments(normalized.additionalEndowments);
  const destinatarValidation = normalized.useCustomDistributionSplit
    ? validateDestinatarProfiles(normalized.destinatarProfiles)
    : { parsedProfiles: [] };
  const relationship = getRelationshipOption(normalized.relationshipId);
  if (!validation.input || !taxValidation.parsedSteps || !loanInterestValidation.parsedSteps) {
    return DEFAULT_RESULT;
  }
  return calculateProjection(
    createProjectionInput(
      validation.input,
      relationship,
      normalized.surplusToRepayment,
      taxValidation.parsedSteps,
      normalized.includeRealEstate ? normalized.comparePaysRealEstateTax : false,
      normalized.bulletLoan,
      normalized.lenderIsTenant,
      normalized.tenantRentFromExternalFunds,
      maintenanceValidation.parsedEvents,
      normalized.bulletLoanReinvest,
      normalized.founderPaysSetupCost,
      normalized.donorCount,
      normalized.erbersatzInstallment,
      loanInterestValidation.parsedSteps,
      normalized.depreciationMethod,
      endowmentsValidation.parsedEndowments,
      normalized.etfType === "distributing"
        ? Math.max(0, parseNumber(normalized.etfDistributionYield) ?? 0) / 100
        : 0,
      destinatarValidation.parsedProfiles,
      normalized.destinatarUseGuenstigerpruefung,
      normalized.destinatarUseGuenstigerpruefung
        ? Math.max(0, parseNumber(normalized.destinatarPersonalTaxRate) ?? 0) / 100
        : null,
      normalized.includeDirectShares
        ? {
            enabled: true,
            initialAmount: Math.max(0, parseNumber(normalized.directShareAmount) ?? 0),
            dividendYield: Math.max(0, parseNumber(normalized.directShareDividendYield) ?? 0) / 100,
            priceGrowthRate: Math.max(0, parseNumber(normalized.directSharePriceGrowth) ?? 0) / 100,
            holdingPercent: Math.max(0, parseNumber(normalized.directShareHoldingPercent) ?? 0),
          }
        : null,
      normalized.includeSonderAfa7b
        ? {
            enabled: true,
            livingAreaSqm: Math.max(0, parseNumber(normalized.livingAreaSqm) ?? 0),
          }
        : null,
      {
        remainingUsefulLifeYears: Math.max(
          0,
          parseNumber(normalized.remainingUsefulLifeYears) ?? 0,
        ),
        inventoryValue: Math.max(0, parseNumber(normalized.inventoryValue) ?? 0),
        inventoryUsefulLifeYears: Math.max(
          1,
          Math.round(parseNumber(normalized.inventoryUsefulLifeYears) ?? 10),
        ),
        annualRunningPropertyCost: Math.max(
          0,
          parseNumber(normalized.annualRunningPropertyCost) ?? 0,
        ),
      },
    ),
  );
}

function toScenarioConfig(state) {
  return {
    formValues: state.formValues,
    relationshipId: state.relationshipId,
    donorCount: state.donorCount,
    erbersatzInstallment: state.erbersatzInstallment,
    churchTaxRate: state.churchTaxRate,
    surplusToRepayment: state.surplusToRepayment,
    comparePaysRealEstateTax: state.comparePaysRealEstateTax,
    bundesland: state.bundesland,
    personalTaxSteps: state.personalTaxSteps,
    loanInterestSteps: state.loanInterestSteps,
    selectedOverviewYear: state.selectedOverviewYear,
    includeRealEstate: state.includeRealEstate,
    includeDistributions: state.includeDistributions,
    compareType: state.compareType,
    bulletLoan: state.bulletLoan,
    bulletLoanShowReturn: state.bulletLoanShowReturn,
    bulletLoanReinvest: state.bulletLoanReinvest,
    lenderIsTenant: state.lenderIsTenant,
    tenantRentFromExternalFunds: state.tenantRentFromExternalFunds,
    founderPaysSetupCost: state.founderPaysSetupCost,
    depreciationMethod: state.depreciationMethod,
    etfType: state.etfType,
    etfDistributionYield: state.etfDistributionYield,
    comparisonEtfCostRatio: state.comparisonEtfCostRatio,
    useCustomDistributionSplit: state.useCustomDistributionSplit,
    destinatarUseGuenstigerpruefung: state.destinatarUseGuenstigerpruefung,
    destinatarPersonalTaxRate: state.destinatarPersonalTaxRate,
    includeDirectShares: state.includeDirectShares,
    directShareAmount: state.directShareAmount,
    directShareDividendYield: state.directShareDividendYield,
    directSharePriceGrowth: state.directSharePriceGrowth,
    directShareHoldingPercent: state.directShareHoldingPercent,
    includeSonderAfa7b: state.includeSonderAfa7b,
    livingAreaSqm: state.livingAreaSqm,
    remainingUsefulLifeYears: state.remainingUsefulLifeYears,
    inventoryValue: state.inventoryValue,
    inventoryUsefulLifeYears: state.inventoryUsefulLifeYears,
    annualRunningPropertyCost: state.annualRunningPropertyCost,
    destinatarProfiles: state.destinatarProfiles,
    additionalEndowments: state.additionalEndowments,
    maintenanceEvents: state.maintenanceEvents,
  };
}

function ServiceWorkerRegistration() {
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== "undefined" && navigator.onLine === false,
  );
  const [offlineDismissed, setOfflineDismissed] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);

  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true);
      setOfflineDismissed(false);
    };
    const handleOnline = () => {
      setIsOffline(false);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    let active = true;
    const registerServiceWorker = () => {
      if (
        (process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test") ||
        !("serviceWorker" in navigator)
      ) {
        return;
      }

      const buildId = process.env.NEXT_PUBLIC_BUILD_ID || "1";
      navigator.serviceWorker
        .register(`/sw.js?v=${encodeURIComponent(buildId)}`)
        .then((registration) => {
          if (!active || !registration) return;
          if (registration.waiting) {
            setWaitingWorker(registration.waiting);
            setUpdateDismissed(false);
          }
          if (typeof registration.addEventListener === "function") {
            registration.addEventListener("updatefound", () => {
              const installing = registration.installing;
              if (!installing || typeof installing.addEventListener !== "function") return;
              installing.addEventListener("statechange", () => {
                if (
                  active &&
                  installing.state === "installed" &&
                  navigator.serviceWorker.controller
                ) {
                  setWaitingWorker(installing);
                  setUpdateDismissed(false);
                }
              });
            });
          }
        })
        .catch(() => {});
    };

    if (document.readyState === "complete") {
      registerServiceWorker();
    } else {
      window.addEventListener("load", registerServiceWorker);
    }

    return () => {
      active = false;
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("load", registerServiceWorker);
    };
  }, []);

  function handleReloadForUpdate() {
    if (waitingWorker && typeof waitingWorker.postMessage === "function") {
      waitingWorker.postMessage({ type: "SKIP_WAITING" });
    }
    window.location.reload();
  }

  const showOffline = isOffline && !offlineDismissed;
  const showUpdate = Boolean(waitingWorker) && !updateDismissed;

  if (!showOffline && !showUpdate) {
    return null;
  }

  return (
    <div className={`${styles.pwaStatusBar} ${styles.noPrint}`}>
      {showOffline && (
        <div className={styles.offlineBadge} role="status">
          <span>Offline-Modus – Berechnungen laufen lokal</span>
          <button
            type="button"
            onClick={() => setOfflineDismissed(true)}
            className={styles.pwaDismissButton}
            aria-label="Offline-Hinweis schließen"
          >
            ×
          </button>
        </div>
      )}
      {showUpdate && (
        <div className={styles.updateBanner} role="status">
          <span>Neue Version verfügbar.</span>
          <button
            type="button"
            onClick={handleReloadForUpdate}
            className={styles.pwaActionButton}
          >
            Neu laden
          </button>
          <button
            type="button"
            onClick={() => setUpdateDismissed(true)}
            className={styles.pwaDismissButton}
            aria-label="Update-Hinweis schließen"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function getActiveCompareWealth(row, compareType, includeRealEstate) {
  if (!includeRealEstate) return row.compareWealth;
  if (compareType === "etfOnly") return row.etfOnlyWealth;
  if (compareType === "selfUse") return row.selfUseWealth;
  return row.compareWealth; // 'rental' (default)
}

function calculateOutcomeDelta(projectionResult, compareType, includeRealEstate) {
  const lastRow = projectionResult.rows[projectionResult.rows.length - 1];
  if (!lastRow) return 0;
  return (
    lastRow.foundationWealth +
    lastRow.personAssetPosition -
    getActiveCompareWealth(lastRow, compareType, includeRealEstate)
  );
}

function formatSignedCurrency(value) {
  if (value > 0) return `+${formatCurrency(value)}`;
  return formatCurrency(value);
}

export default function Home() {
  const [
    {
      formValues,
      relationshipId,
      donorCount,
      erbersatzInstallment,
      churchTaxRate,
      surplusToRepayment,
      comparePaysRealEstateTax,
      bundesland,
      personalTaxSteps,
      loanInterestSteps,
      selectedOverviewYear,
      includeRealEstate,
      includeDistributions,
      compareType,
      bulletLoan,
      bulletLoanShowReturn,
      bulletLoanReinvest,
      lenderIsTenant,
      tenantRentFromExternalFunds,
      founderPaysSetupCost,
      depreciationMethod,
      etfType,
      etfDistributionYield,
      useCustomDistributionSplit,
      destinatarUseGuenstigerpruefung,
      destinatarPersonalTaxRate,
      includeDirectShares,
      directShareAmount,
      directShareDividendYield,
      directSharePriceGrowth,
      directShareHoldingPercent,
      includeSonderAfa7b,
      livingAreaSqm,
      remainingUsefulLifeYears,
      inventoryValue,
      inventoryUsefulLifeYears,
      annualRunningPropertyCost,
      comparisonEtfCostRatio,
      destinatarProfiles,
      additionalEndowments,
      maintenanceEvents,
      scenarios,
      scenarioNameInput,
      activeScenarioName,
      result,
    },
    setState,
  ] = useState({
    formValues: DEFAULT_FORM_VALUES,
    relationshipId: DEFAULT_RELATIONSHIP_ID,
    donorCount: 1,
    erbersatzInstallment: true,
    churchTaxRate: 0,
    surplusToRepayment: false,
    comparePaysRealEstateTax: false,
    bundesland: null,
    personalTaxSteps: DEFAULT_PERSONAL_TAX_STEPS,
    loanInterestSteps: [],
    selectedOverviewYear: "all",
    includeRealEstate: false,
    includeDistributions: false,
    compareType: "rental",
    bulletLoan: false,
    bulletLoanShowReturn: false,
    bulletLoanReinvest: false,
    lenderIsTenant: false,
    tenantRentFromExternalFunds: false,
    founderPaysSetupCost: false,
    depreciationMethod: "linear",
    etfType: "accumulating",
    etfDistributionYield: "2",
    comparisonEtfCostRatio: "0.2",
    useCustomDistributionSplit: false,
    destinatarUseGuenstigerpruefung: false,
    destinatarPersonalTaxRate: "14",
    includeDirectShares: false,
    directShareAmount: "100000",
    directShareDividendYield: "3",
    directSharePriceGrowth: "5",
    directShareHoldingPercent: "10",
    includeSonderAfa7b: false,
    livingAreaSqm: "100",
    remainingUsefulLifeYears: "",
    inventoryValue: "0",
    inventoryUsefulLifeYears: "10",
    annualRunningPropertyCost: "0",
    destinatarProfiles: [
      { name: "Destinatär 1", allowance: "1000", ratio: "1", personalTaxRate: "" },
      { name: "Destinatär 2", allowance: "1000", ratio: "1", personalTaxRate: "" },
    ],
    additionalEndowments: [],
    maintenanceEvents: [],
    scenarios: [],
    scenarioNameInput: "",
    activeScenarioName: "",
    result: DEFAULT_RESULT,
  });

  const [importBannerVisible, setImportBannerVisible] = useState(false);
  const [loanOptMinRate, setLoanOptMinRate] = useState("2.0");
  const [loanOptMaxRate, setLoanOptMaxRate] = useState("6.0");
  const [goalSeekParam, setGoalSeekParam] = useState("initialCapital");
  const [goalSeekYear, setGoalSeekYear] = useState("15");
  const [refinancePrincipal, setRefinancePrincipal] = useState("250000");
  const [refinanceCurrentRate, setRefinanceCurrentRate] = useState("4.5");
  const [refinanceNewRate, setRefinanceNewRate] = useState("3.0");
  const [refinanceYears, setRefinanceYears] = useState("10");
  const [refinancePenalty, setRefinancePenalty] = useState("8000");
  const [comparisonLocations, setComparisonLocations] = useState([
    { label: "Monheim am Rhein", gewStMultiplier: "250", bundeslandName: "Nordrhein-Westfalen" },
    { label: "Zossen", gewStMultiplier: "200", bundeslandName: "Brandenburg" },
    { label: "München", gewStMultiplier: "490", bundeslandName: "Bayern" },
    { label: "Berlin", gewStMultiplier: "410", bundeslandName: "Berlin" },
  ]);
  const [erbsTimingExtra, setErbsTimingExtra] = useState("20000");
  const [erbsTimingWindow, setErbsTimingWindow] = useState("5");
  const [loanRatioTotalCapital, setLoanRatioTotalCapital] = useState("");
  const [rentModelOption, setRentModelOption] = useState("growth");
  const [rentGrowthPct, setRentGrowthPct] = useState("2.0");
  const [rentStepYear, setRentStepYear] = useState("5");
  const [rentStepMonthly, setRentStepMonthly] = useState("2500");
  const [usufructDonorAge, setUsufructDonorAge] = useState("60");
  const [usufructAnnualYield, setUsufructAnnualYield] = useState("20000");
  const [costNotary, setCostNotary] = useState("3000");
  const [costSupervisory, setCostSupervisory] = useState("1500");
  const [costTaxAdviser, setCostTaxAdviser] = useState("2500");
  const [costAnnualAccounts, setCostAnnualAccounts] = useState("1500");
  const [costBankFees, setCostBankFees] = useState("500");
  const [costInflationPct, setCostInflationPct] = useState("2.0");
  const [cashReserveMonths, setCashReserveMonths] = useState("6");
  const [cashReserveRatePct, setCashReserveRatePct] = useState("2.0");
  const [vacancyRatePct, setVacancyRatePct] = useState("5.0");
  const [solarCost, setSolarCost] = useState("15000");
  const [solarYield, setSolarYield] = useState("1800");
  const [solarLifeYears, setSolarLifeYears] = useState("20");
  const [solarKwp, setSolarKwp] = useState("10");
  const [businessAssetValue, setBusinessAssetValue] = useState("1000000");
  const [businessReliefOption, setBusinessReliefOption] = useState("85");
  const [businessPayrollFulfilled, setBusinessPayrollFulfilled] = useState(true);
  const [businessHoldingFulfilled, setBusinessHoldingFulfilled] = useState(true);
  const [listedModernizationCost, setListedModernizationCost] = useState("100000");

  // Local state for the property value slider UI
  const [propertyTotalStr, setPropertyTotalStr] = useState(() => {
    const bv = parseFloat(DEFAULT_FORM_VALUES.buildingValue) || 0;
    const lv = parseFloat(DEFAULT_FORM_VALUES.landValue) || 0;
    return String(bv + lv);
  });
  const [buildingRatio, setBuildingRatio] = useState(() => {
    const bv = parseFloat(DEFAULT_FORM_VALUES.buildingValue) || 0;
    const lv = parseFloat(DEFAULT_FORM_VALUES.landValue) || 0;
    const total = bv + lv;
    return total > 0 ? Math.round((bv / total) * 100) : 50;
  });
  const scenarioFileInputRef = useRef(null);
  const [scenarioImportNotice, setScenarioImportNotice] = useState(null);
  const [compareScenarioName, setCompareScenarioName] = useState("");
  const [showRealValues, setShowRealValues] = useState(false);
  const [includeCsvAssumptions, setIncludeCsvAssumptions] = useState(false);

  const activeScenarioMetrics = useMemo(
    () => extractScenarioMetrics(result, compareType, includeRealEstate),
    [result, compareType, includeRealEstate],
  );

  const selectedCompareScenario = useMemo(
    () => scenarios.find((entry) => entry.name === compareScenarioName) ?? null,
    [scenarios, compareScenarioName],
  );

  const compareScenarioMetricsResult = useMemo(() => {
    if (!selectedCompareScenario) return null;
    const normalizedCompare = normalizeConfig(selectedCompareScenario.config);
    const compareResult = calculateResultFromConfig(normalizedCompare);
    return extractScenarioMetrics(
      compareResult,
      normalizedCompare.compareType,
      normalizedCompare.includeRealEstate,
    );
  }, [selectedCompareScenario]);

  // Sync slider UI state when formValues change externally (e.g. scenario loading)
  useEffect(() => {
    const bv = parseFloat(formValues.buildingValue) || 0;
    const lv = parseFloat(formValues.landValue) || 0;
    const total = bv + lv;
    const ratio = total > 0 ? Math.round((bv / total) * 100) : 50;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPropertyTotalStr((prev) => {
      const prevTotal = parseFloat(prev) || 0;
      return Math.abs(prevTotal - total) > 0.5 ? String(total) : prev;
    });
    setBuildingRatio((prev) => (prev !== ratio ? ratio : prev));
  }, [formValues.buildingValue, formValues.landValue]);

  // Load saved values from localStorage and apply URL query parameters on first mount
  useEffect(() => {
    let loadedConfig = null;
    let loadedScenarios = [];

    try {
      const saved = localStorage.getItem(STORAGE_KEY_V2);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.version === STORAGE_VERSION) {
          loadedConfig = normalizeConfig(parsed.current);
          loadedScenarios = Array.isArray(parsed.scenarios)
            ? parsed.scenarios
                .filter((scenario) => typeof scenario?.name === "string" && scenario.name.trim().length > 0)
                .map((scenario) => ({
                  name: scenario.name.trim(),
                  config: normalizeConfig(scenario.config),
                }))
            : [];
        }
      }
    } catch {
      // ignore storage errors
    }

    const hashConfig = decodeConfigFromHash(window.location.hash);
    if (hashConfig) {
      loadedConfig = hashConfig;
    }

    const queryParams = parseQueryParams(window.location.search);
    const hasQueryParams = Object.keys(queryParams.formValues).length > 0;

    if (!loadedConfig && !hasQueryParams) return;

    const baseConfig = loadedConfig ?? normalizeConfig();
    const mergedConfig = hasQueryParams
      ? normalizeConfig({
          ...baseConfig,
          formValues: {
            ...baseConfig.formValues,
            ...queryParams.formValues,
          },
        })
      : baseConfig;
    const nextResult = calculateResultFromConfig(mergedConfig);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({
      ...mergedConfig,
      scenarios: loadedScenarios,
      scenarioNameInput: "",
      activeScenarioName: "",
      result: nextResult,
    });

    if (hasQueryParams && queryParams.source === "buisness-calculation") {
      setImportBannerVisible(true);
    }
  }, []);

  // Persist values to localStorage whenever they change (debounced to 300 ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY_V2,
          JSON.stringify({
            version: STORAGE_VERSION,
            current: {
              formValues,
              relationshipId,
              donorCount,
              erbersatzInstallment,
              churchTaxRate,
              surplusToRepayment,
              comparePaysRealEstateTax,
              bundesland,
              personalTaxSteps,
              loanInterestSteps,
              selectedOverviewYear,
              includeRealEstate,
              includeDistributions,
              compareType,
              bulletLoan,
              bulletLoanShowReturn,
              bulletLoanReinvest,
              lenderIsTenant,
              tenantRentFromExternalFunds,
              founderPaysSetupCost,
              depreciationMethod,
              etfType,
              etfDistributionYield,
              useCustomDistributionSplit,
              destinatarUseGuenstigerpruefung,
              destinatarPersonalTaxRate,
              includeDirectShares,
              directShareAmount,
              directShareDividendYield,
              directSharePriceGrowth,
              directShareHoldingPercent,
              includeSonderAfa7b,
              livingAreaSqm,
              remainingUsefulLifeYears,
              inventoryValue,
              inventoryUsefulLifeYears,
              annualRunningPropertyCost,
              comparisonEtfCostRatio,
              destinatarProfiles,
              additionalEndowments,
              maintenanceEvents,
            },
            scenarios,
          }),
        );
      } catch {
        // ignore storage errors
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [
    formValues,
    relationshipId,
    donorCount,
    erbersatzInstallment,
    churchTaxRate,
    surplusToRepayment,
    comparePaysRealEstateTax,
    bundesland,
    personalTaxSteps,
    loanInterestSteps,
    selectedOverviewYear,
    includeRealEstate,
    includeDistributions,
    compareType,
    bulletLoan,
    bulletLoanShowReturn,
    bulletLoanReinvest,
    lenderIsTenant,
    tenantRentFromExternalFunds,
    founderPaysSetupCost,
    depreciationMethod,
    etfType,
    etfDistributionYield,
    comparisonEtfCostRatio,
    useCustomDistributionSplit,
    destinatarUseGuenstigerpruefung,
    destinatarPersonalTaxRate,
    includeDirectShares,
    directShareAmount,
    directShareDividendYield,
    directSharePriceGrowth,
    directShareHoldingPercent,
    includeSonderAfa7b,
    livingAreaSqm,
    remainingUsefulLifeYears,
    inventoryValue,
    inventoryUsefulLifeYears,
    annualRunningPropertyCost,
    destinatarProfiles,
    additionalEndowments,
    maintenanceEvents,
    scenarios,
  ]);

  const validation = useMemo(
    () => validateFormValues(getEffectiveFormValues(formValues, includeRealEstate, includeDistributions), bulletLoan),
    [formValues, includeRealEstate, includeDistributions, bulletLoan],
  );
  const taxStepsValidation = useMemo(() => validatePersonalTaxSteps(personalTaxSteps), [personalTaxSteps]);
  const loanInterestStepsValidation = useMemo(
    () => validateLoanInterestSteps(loanInterestSteps),
    [loanInterestSteps],
  );
  const maintenanceValidation = useMemo(() => validateMaintenanceEvents(maintenanceEvents), [maintenanceEvents]);
  const hasInvalidFields = validation.invalidIds.length > 0;
  const hasInvalidTaxSteps = taxStepsValidation.parsedSteps === null;
  const hasInvalidLoanInterestSteps = loanInterestStepsValidation.parsedSteps === null;
  const hasInvalidMaintenanceEvents = maintenanceValidation.invalidIndices.length > 0;
  const invalidFields = useMemo(
    () =>
      FIELD_DEFINITIONS.filter((field) => validation.invalidIds.includes(field.id)).map(
        (field) => ({ id: field.id, label: field.label }),
      ),
    [validation.invalidIds],
  );
  const selectedRelationship = useMemo(
    () => getRelationshipOption(relationshipId),
    [relationshipId],
  );
  const overviewYearOptions = useMemo(
    () => result.rows.map((row) => row.year),
    [result.rows],
  );
  const normalizedOverviewYear = selectedOverviewYear !== "all"
    && !overviewYearOptions.includes(Number(selectedOverviewYear))
    ? "all"
    : selectedOverviewYear;
  const visibleOverviewRows = useMemo(
    () => (normalizedOverviewYear === "all"
      ? result.rows
      : result.rows.filter((row) => row.year === Number(normalizedOverviewYear))),
    [normalizedOverviewYear, result.rows],
  );

  const firstYear = result.rows[1] ?? result.rows[0];
  const lastYear = result.rows[result.rows.length - 1];

  const compareScenarioLabel = !includeRealEstate
    ? "Privates ETF-Investment"
    : compareType === "etfOnly"
      ? "Gleiches Kapital, nur ETF"
      : compareType === "selfUse"
        ? "Selbstnutzung"
        : "Privatvermietung";

  const compareTaxCardDetail = result.input.comparePaysRealEstateTax
    ? ", inkl. Grunderwerbsteuer"
    : ", ohne Grunderwerbsteuer";
  const compareTaxFormulaDetail = result.input.comparePaysRealEstateTax
    ? `, mit ${formatCurrency(result.privateRealEstateTax)} GrESt`
    : ", ohne GrESt";
  const totalFoundingCost = result.giftTax + result.foundationSetupCost;
  // Reusable formula fragment for founding-cost display in year-0 detail rows
  const setupCostFormulaFragment = result.input.founderPaysSetupCost
    ? " — Gründungskosten vom Stifter getragen"
    : ` − ${formatCurrency(result.foundationSetupCost)} (Gründungskosten)`;
  const setupCostTaxFormulaFragment = result.input.founderPaysSetupCost
    ? " — Gründungskosten vom Stifter getragen, kein Abzug"
    : ` − ${formatCurrency(result.foundationSetupCost)} (Gründungskosten)`;

  const breakEvenMatch = calculateBreakEvenYear(result.rows, compareType, includeRealEstate);
  const cards = [
    {
      title: "Gründungskosten gesamt (Jahr 0)",
      value: formatCurrency(totalFoundingCost),
      detail: `${formatCurrency(result.giftTax)} (Schenkungssteuer) + ${formatCurrency(result.foundationSetupCost)} (einmalige Gründungskosten)`,
    },
    {
      title: "Schenkungssteuer bei Gründung",
      value: formatCurrency(result.giftTax),
      detail: `${selectedRelationship.shortLabel}: effektiv ${formatDecimalAsPercent(result.effectiveGiftTaxRate)}, Freibetrag ${formatCurrency(result.giftTaxAllowance)}`,
    },
    {
      title: "Gründungskosten (einmalig)",
      value: formatCurrency(result.foundationSetupCost),
      detail: "Notar, Behörden und Kapitalbindung gemäß Gründungsanforderungen",
    },
    {
      title: "Grunderwerbsteuer",
      value: formatCurrency(result.realEstateTax),
      detail: `${formatPercent(result.input.realEstateTaxRate * 100)} auf ${formatCurrency(result.propertyValue)}`,
      realEstateOnly: true,
    },
    {
      title: "Kaufpreis Immobilie",
      value: formatCurrency(result.propertyValue),
      detail: `Gebäude ${formatCurrency(result.input.buildingValue)} + Grundstück ${formatCurrency(result.input.landValue)}`,
      realEstateOnly: true,
    },
    {
      title: result.input.bulletLoan
        ? `Endfälliges Darlehen (${result.input.loanTermYears} Jahre)`
        : (result.deferredPurchase
            ? `Annuitätsdarlehen (ab Immobilienkauf${result.purchaseYear !== null ? ` Jahr ${result.purchaseYear}` : ""})`
            : "Annuitätsdarlehen (Jahr 1)"),
      value: result.input.bulletLoan
        ? formatCurrency(result.input.loanAmount * result.input.loanInterestRate)
        : formatCurrency(result.input.loanAmount * (result.input.loanInterestRate + result.input.loanRepaymentRate)),
      detail: result.input.bulletLoan
        ? `Zinszahlung p.a.: ${formatPercent(result.input.loanInterestRate * 100)} auf ${formatCurrency(result.input.loanAmount)}, Rückzahlung in Jahr ${result.input.loanTermYears}`
        : `Zinsrate ${formatPercent(result.input.loanInterestRate * 100)} + Tilgungsrate ${formatPercent(result.input.loanRepaymentRate * 100)} auf ${formatCurrency(result.input.loanAmount)}`,
      loanOnly: true,
    },
    ...(result.input.bulletLoan && bulletLoanShowReturn ? (() => {
      const loanFullyRepaid = result.input.loanTermYears <= result.input.projectionYears;
      const termYear = Math.min(result.input.loanTermYears, result.input.projectionYears);
      const termRow = result.rows.find((r) => r.year === termYear) ?? lastYear;
      const netReturn = (loanFullyRepaid ? result.input.loanAmount : 0) + termRow.personCumulativeGrossInterest - termRow.personCumulativeInterestTax;
      return [{
        title: loanFullyRepaid
          ? `Endfälliges Darlehen: Netto-Gesamtrückfluss (Jahr ${termYear})`
          : `Endfälliges Darlehen: Netto-Zwischenbilanz (Jahr ${termYear}, Laufzeit endet erst Jahr ${result.input.loanTermYears})`,
        value: formatCurrency(netReturn),
        detail: loanFullyRepaid
          ? `${formatCurrency(result.input.loanAmount)} (Kapitalrückzahlung) + ${formatCurrency(termRow.personCumulativeGrossInterest)} (kum. Zinsen) − ${formatCurrency(termRow.personCumulativeInterestTax)} (kum. Steuer auf Zinsen)`
          : `Achtung: Laufzeitende (Jahr ${result.input.loanTermYears}) liegt außerhalb des Betrachtungszeitraums – Kapital noch nicht zurückgezahlt. ${formatCurrency(termRow.personCumulativeGrossInterest)} (kum. Zinsen bis Jahr ${termYear}) − ${formatCurrency(termRow.personCumulativeInterestTax)} (kum. Steuer auf Zinsen)`,
        loanOnly: true,
      }];
    })() : []),
    {
      title: "Mieteinnahmen p.a.",
      value: formatCurrency(result.annualRent),
      detail: result.deferredPurchase && result.purchaseYear === null
        ? "Immobilie nicht erworben im Betrachtungszeitraum – keine Mieteinnahmen"
        : `${formatCurrency(result.input.monthlyRent)} pro Monat${result.deferredPurchase && result.purchaseYear !== null ? ` (ab Jahr ${result.purchaseYear})` : ""}${result.input.inflationRate > 0 ? `, jährliche Steigerung ${formatDecimalAsPercent(result.input.inflationRate)}` : ""}`,
      realEstateOnly: true,
    },
    {
      title: result.input.depreciationMethod === "degressive" ? "AfA (Jahr 1)" : "AfA p.a.",
      value: formatCurrency(result.annualDepreciationBase),
      detail:
        result.input.depreciationMethod === "degressive"
          ? `${formatPercent(DEGRESSIVE_AFA_RATE * 100)} degressiv (§ 7 Abs. 5a EStG) auf ${formatCurrency(result.depreciableBuildingBase)}${result.deferredPurchase && result.purchaseYear !== null ? ` (ab Jahr ${result.purchaseYear})` : ""}`
          : `${formatPercent(result.input.depreciationRate * 100)} auf ${formatCurrency(result.depreciableBuildingBase)}${result.deferredPurchase && result.purchaseYear !== null ? ` (ab Jahr ${result.purchaseYear})` : ""}`,
      realEstateOnly: true,
    },
    {
      ...(result.deferredPurchase
        ? {
            title: result.purchaseYear !== null
              ? `Stiftung: Immobilienkauf in Jahr ${result.purchaseYear}`
              : "Stiftung: Immobilienkauf – nicht im Betrachtungszeitraum",
            value: result.purchaseYear !== null
              ? formatCurrency(result.propertyValue + result.realEstateTax)
              : "–",
            detail: result.purchaseYear !== null
              ? `ETF-Phase bis Jahr ${result.purchaseYear - 1}; Kaufpreis ${formatCurrency(result.propertyValue)} + GrESt ${formatCurrency(result.realEstateTax)}`
              : `ETF wächst auf ${formatCurrency(result.rows[result.rows.length - 1]?.foundationEtfLiquidationValue ?? 0)} (Liquidationswert Jahr ${result.input.projectionYears})`,
          }
        : {
            title: "Stiftung: Startliquidität nach Ankauf",
            value: formatCurrency(result.initialCash),
            detail: "Jahr 0 vor laufender Bewirtschaftung",
          }),
      realEstateOnly: true,
    },
    {
      title: "Stiftung: Nettovermögen Jahr 1",
      value: formatCurrency(firstYear.foundationWealth),
      detail: result.deferredPurchase && !(firstYear.propertyOwned)
        ? `ETF-Phase: Verwaltungskosten ${formatCurrency(result.input.annualAdminCost)} p.a.`
        : `Liquiditätsüberschuss ${formatCurrency(firstYear.foundationCashFlow)}`,
    },
    {
      title: `Stiftung: Nettovermögen Jahr ${result.input.projectionYears}${showRealValues ? " (real)" : ""}`,
      value: formatCurrency(
        showRealValues
          ? adjustForInflation(lastYear.foundationWealth, lastYear.year, result.input.inflationRate)
          : lastYear.foundationWealth,
      ),
      detail: `Restdarlehen ${formatCurrency(lastYear.remainingLoan)}`,
    },
    {
      title: `Person: Vermögensposition Jahr ${result.input.projectionYears}${showRealValues ? " (real)" : ""}`,
      value: formatCurrency(
        showRealValues
          ? adjustForInflation(lastYear.personAssetPosition, lastYear.year, result.input.inflationRate)
          : lastYear.personAssetPosition,
      ),
      detail: `Persönlicher Steuersatz ${formatPercent(lastYear.personalTaxRate * 100)}, Sparerpauschbetrag ${formatCurrency(result.input.saverAllowance)}, ETF-Rendite ${formatPercent(result.input.etfReturnRate * 100)}, ETF-Steuer ${formatPercent(result.input.privateEtfTaxRate * 100)}, Teilfreistellung ${formatPercent(result.input.privateEtfPartialExemptionRate * 100)}`,
      loanOnly: true,
    },
    {
      title: `Vergleichsvermögen Jahr ${result.input.projectionYears} (${compareScenarioLabel})${showRealValues ? " (real)" : ""}`,
      value: formatCurrency(
        showRealValues
          ? adjustForInflation(
              getActiveCompareWealth(lastYear, compareType, includeRealEstate),
              lastYear.year,
              result.input.inflationRate,
            )
          : getActiveCompareWealth(lastYear, compareType, includeRealEstate),
      ),
      detail: !includeRealEstate
        ? `Ohne Stiftung, Kapital direkt in ETF investiert (${formatPercent(result.input.etfReturnRate * 100)}; ETF-Steuer ${formatPercent(result.input.privateEtfTaxRate * 100)}; Teilfreistellung ${formatPercent(result.input.privateEtfPartialExemptionRate * 100)}; Sparerpauschbetrag ${formatCurrency(result.input.saverAllowance)})`
        : compareType === "etfOnly"
          ? `Gleiches Startkapital (${formatCurrency(result.input.initialCapital)}) ohne Immobilie, vollständig in ETF investiert (${formatPercent(result.input.etfReturnRate * 100)}; ETF-Steuer ${formatPercent(result.input.privateEtfTaxRate * 100)}; Teilfreistellung ${formatPercent(result.input.privateEtfPartialExemptionRate * 100)}; Sparerpauschbetrag ${formatCurrency(result.input.saverAllowance)})`
          : compareType === "selfUse"
            ? `Eigennutzung ohne AfA, kein Mietvorteil (fairer Vergleich)${compareTaxCardDetail}, Sparerpauschbetrag ${formatCurrency(result.input.saverAllowance)}, positive Liquidität in ETF (${formatPercent(result.input.etfReturnRate * 100)}; ETF-Steuer ${formatPercent(result.input.privateEtfTaxRate * 100)}; Teilfreistellung ${formatPercent(result.input.privateEtfPartialExemptionRate * 100)})`
            : `Ohne Stiftung, ohne Darlehen, ohne Verwaltungskosten, Mieteinnahmen zu ${formatPercent(lastYear.personalTaxRate * 100)} versteuert${compareTaxCardDetail}, Sparerpauschbetrag ${formatCurrency(result.input.saverAllowance)}, positive Liquidität in ETF (${formatPercent(result.input.etfReturnRate * 100)}; ETF-Steuer ${formatPercent(result.input.privateEtfTaxRate * 100)}; Teilfreistellung ${formatPercent(result.input.privateEtfPartialExemptionRate * 100)})`,
    },
    {
      title: "Break-Even-Jahr",
      value: breakEvenMatch ? `Jahr ${breakEvenMatch.year}` : "Nicht erreicht",
      detail: breakEvenMatch
        ? `Stiftung + Privatperson überholen ${compareScenarioLabel} ab Jahr ${breakEvenMatch.year}`
        : `Innerhalb von ${result.input.projectionYears} Jahren kein Break-Even`,
    },
    (() => {
      const structureCostAnalysis = calculateStructureCostVsTaxSavings(result, {
        compareType,
        includeRealEstate,
      });
      const returnText =
        structureCostAnalysis.returnOnCost !== null
          ? ` (Rendite ${structureCostAnalysis.returnOnCost >= 0 ? "+" : "−"}${formatPercent(Math.abs(structureCostAnalysis.returnOnCost) * 100)})`
          : "";
      return {
        title: "Strukturkosten vs. Steuerersparnis",
        value:
          structureCostAnalysis.paybackYear !== null
            ? `Amortisation Jahr ${structureCostAnalysis.paybackYear}`
            : "Keine Amortisation",
        detail: `Strukturkosten ${formatCurrency(structureCostAnalysis.finalStructureCost)} vs. Steuerersparnis ${formatCurrency(structureCostAnalysis.finalTaxSaving)}${returnText}`,
      };
    })(),
  ].filter((card) => (!card.realEstateOnly || includeRealEstate) && (!card.loanOnly || result.input.loanAmount > 0));

  const sensitivityScenarios = useMemo(() => {
    const { input, rows } = result;
    if (rows.length === 0) return [];

    const lastBaseRow = rows[rows.length - 1];
    const baseOutcomeDelta =
      lastBaseRow.foundationWealth +
      lastBaseRow.personAssetPosition -
      getActiveCompareWealth(lastBaseRow, compareType, includeRealEstate);
    const variants = [
      {
        id: "etf-return-minus",
        title: "ETF-Rendite −1 Prozentpunkt",
        updatedInput: {
          etfReturnRate: Math.max(0, input.etfReturnRate - 0.01),
        },
      },
      {
        id: "etf-return-plus",
        title: "ETF-Rendite +1 Prozentpunkt",
        updatedInput: {
          etfReturnRate: input.etfReturnRate + 0.01,
        },
      },
      {
        id: "rent-minus",
        title: "Mieteinnahmen −10 %",
        updatedInput: {
          monthlyRent: Math.max(0, input.monthlyRent * 0.9),
        },
        realEstateOnly: true,
      },
      {
        id: "rent-plus",
        title: "Mieteinnahmen +10 %",
        updatedInput: {
          monthlyRent: input.monthlyRent * 1.1,
        },
        realEstateOnly: true,
      },
    ];

    return variants
      .filter((variant) => !variant.realEstateOnly || includeRealEstate)
      .map((variant) => {
        const variantResult = calculateProjection({
          ...input,
          ...variant.updatedInput,
        });
        const variantOutcomeDelta = calculateOutcomeDelta(
          variantResult,
          compareType,
          includeRealEstate,
        );
        const impact = variantOutcomeDelta - baseOutcomeDelta;
        return {
          id: variant.id,
          title: variant.title,
          outcomeDelta: variantOutcomeDelta,
          impact,
        };
      });
  }, [result, compareType, includeRealEstate]);

  const wealthChart = useMemo(() => {
    if (result.rows.length === 0) {
      return {
        chartWidth: 900,
        chartHeight: 340,
        margin: {
          top: 20,
          right: 20,
          bottom: 48,
          left: 72,
        },
        xAxisLabelOffset: CHART_X_AXIS_LABEL_OFFSET,
        lines: [],
        yTicks: [],
        xTicks: [],
      };
    }

    const chartWidth = 900;
    const chartHeight = 340;
    const margin = {
      top: 20,
      right: 20,
      bottom: 48,
      left: 72,
    };
    const xAxisLabelOffset = CHART_X_AXIS_LABEL_OFFSET;
    const innerWidth = chartWidth - margin.left - margin.right;
    const innerHeight = chartHeight - margin.top - margin.bottom;
    const maxIndex = Math.max(1, result.rows.length - 1);

    const compareSeriesLabel = `Vergleich: ${compareScenarioLabel} (ohne Stiftung)`;

    const effectiveInflationRate = showRealValues ? result.input.inflationRate : 0;
    const allSeries = [
      {
        id: "foundation",
        label: "Stiftung",
        color: "#2563eb",
        values: result.rows.map((row) => ({
          year: row.year,
          value: adjustForInflation(row.foundationWealth, row.year, effectiveInflationRate),
        })),
      },
      {
        id: "person",
        label: "Privatperson (Darlehensgeber)",
        color: "#0f766e",
        values: result.rows.map((row) => ({
          year: row.year,
          value: adjustForInflation(row.personAssetPosition, row.year, effectiveInflationRate),
        })),
        loanOnly: true,
      },
      {
        id: "total",
        label: "Gesamtvermögen",
        color: "#7c3aed",
        values: result.rows.map((row) => ({
          year: row.year,
          value: adjustForInflation(
            row.foundationWealth + row.personAssetPosition,
            row.year,
            effectiveInflationRate,
          ),
        })),
        loanOnly: true,
      },
      {
        id: "compare",
        label: compareSeriesLabel,
        color: "#ea580c",
        values: result.rows.map((row) => ({
          year: row.year,
          value: adjustForInflation(
            getActiveCompareWealth(row, compareType, includeRealEstate),
            row.year,
            effectiveInflationRate,
          ),
        })),
      },
    ];
    const series = allSeries.filter((s) => (!s.realEstateOnly || includeRealEstate) && (!s.loanOnly || result.input.loanAmount > 0));

    const allValues = series.flatMap((line) => line.values.map((entry) => entry.value));
    const minValue = Math.min(CHART_MIN_VALUE_FLOOR, ...allValues);
    const maxValue = Math.max(...allValues);
    const valueRange = maxValue - minValue || 1;

    const yFromValue = (value) =>
      margin.top + ((maxValue - value) / valueRange) * innerHeight;
    const xFromIndex = (index) =>
      margin.left + (index / maxIndex) * innerWidth;

    const lines = series.map((line) => ({
      ...line,
      points: line.values.map((entry, index) => ({
        x: xFromIndex(index),
        y: yFromValue(entry.value),
        year: entry.year,
        value: entry.value,
      })),
    }));

    const yTicks = Array.from({ length: CHART_Y_TICK_COUNT }, (_, index) => {
      const ratio = index / Math.max(1, CHART_Y_TICK_COUNT - 1);
      const value = maxValue - valueRange * ratio;
      return {
        value,
        y: yFromValue(value),
      };
    });

    const xTickStep = Math.max(1, Math.ceil(result.rows.length / CHART_MAX_X_TICKS));
    const xTicks = result.rows
      .map((row, index) => ({
        index,
        year: row.year,
        x: xFromIndex(index),
      }))
      .filter(
        (tick, index, allTicks) =>
          index === 0 || index === allTicks.length - 1 || tick.index % xTickStep === 0,
      );

    const breakEvenResult = calculateBreakEvenYear(result.rows, compareType, includeRealEstate);
    const breakEven =
      breakEvenResult !== null
        ? {
            year: breakEvenResult.year,
            x: xFromIndex(breakEvenResult.index),
          }
        : null;

    return {
      chartWidth,
      chartHeight,
      margin,
      xAxisLabelOffset,
      lines,
      yTicks,
      xTicks,
      breakEven,
    };
  }, [result.rows, result.input.loanAmount, result.input.inflationRate, includeRealEstate, compareType, compareScenarioLabel, showRealValues]);

  function handleFieldChange(fieldId, value) {
    setState((currentState) => {
      const nextFormValues = {
        ...currentState.formValues,
        [fieldId]: value,
      };
      const nextValidation = validateFormValues(getEffectiveFormValues(nextFormValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);

      return {
        ...currentState,
        formValues: nextFormValues,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleRealEstateValuesChange(buildingVal, landVal) {
    setState((currentState) => {
      const nextFormValues = {
        ...currentState.formValues,
        buildingValue: buildingVal,
        landValue: landVal,
      };
      const nextValidation = validateFormValues(getEffectiveFormValues(nextFormValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);

      return {
        ...currentState,
        formValues: nextFormValues,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleRelationshipChange(nextRelationshipId) {
    setState((currentState) => {
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      const nextRelationship = getRelationshipOption(nextRelationshipId);
      return {
        ...currentState,
        relationshipId: nextRelationship.id,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                nextRelationship,
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleDonorCountChange(twoDonors) {
    const nextDonorCount = twoDonors ? 2 : 1;
    setState((currentState) => {
      const validation = validateFormValues(
        getEffectiveFormValues(
          currentState.formValues,
          currentState.includeRealEstate,
          currentState.includeDistributions,
        ),
        currentState.bulletLoan,
      );
      const taxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      const maintenanceValidation = validateMaintenanceEvents(currentState.maintenanceEvents);
      if (!validation.input || !taxValidation.parsedSteps) {
        return {
          ...currentState,
          donorCount: nextDonorCount,
        };
      }

      const result = calculateProjection(
        createProjectionInput(
          validation.input,
          getRelationshipOption(currentState.relationshipId),
          currentState.surplusToRepayment,
          taxValidation.parsedSteps,
          currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
          currentState.bulletLoan,
          currentState.lenderIsTenant,
          currentState.tenantRentFromExternalFunds,
          maintenanceValidation.parsedEvents,
          currentState.bulletLoanReinvest,
          currentState.founderPaysSetupCost,
          nextDonorCount,
        ),
      );

      return {
        ...currentState,
        donorCount: nextDonorCount,
        result,
      };
    });
  }

  function handleErbersatzInstallmentToggle(checked) {
    setState((currentState) => {
      const validation = validateFormValues(
        getEffectiveFormValues(
          currentState.formValues,
          currentState.includeRealEstate,
          currentState.includeDistributions,
        ),
        currentState.bulletLoan,
      );
      const taxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      const maintenanceValidation = validateMaintenanceEvents(currentState.maintenanceEvents);
      if (!validation.input || !taxValidation.parsedSteps) {
        return {
          ...currentState,
          erbersatzInstallment: checked,
        };
      }

      const result = calculateProjection(
        createProjectionInput(
          validation.input,
          getRelationshipOption(currentState.relationshipId),
          currentState.surplusToRepayment,
          taxValidation.parsedSteps,
          currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
          currentState.bulletLoan,
          currentState.lenderIsTenant,
          currentState.tenantRentFromExternalFunds,
          maintenanceValidation.parsedEvents,
          currentState.bulletLoanReinvest,
          currentState.founderPaysSetupCost,
          currentState.donorCount,
          checked,
        ),
      );

      return {
        ...currentState,
        erbersatzInstallment: checked,
        result,
      };
    });
  }

  function handleChurchTaxChange(rawRate) {
    const nextRate = [0, 8, 9].includes(Number(rawRate)) ? Number(rawRate) : 0;
    const effectivePercent = (calculateAbgeltungsteuerWithChurchTax(nextRate / 100) * 100).toFixed(3);
    setState((currentState) => {
      const nextFormValues = {
        ...currentState.formValues,
        privateEtfTaxRate: effectivePercent,
        destinatarTaxRate: effectivePercent,
      };
      const validation = validateFormValues(
        getEffectiveFormValues(
          nextFormValues,
          currentState.includeRealEstate,
          currentState.includeDistributions,
        ),
        currentState.bulletLoan,
      );
      const taxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      const maintenanceValidation = validateMaintenanceEvents(currentState.maintenanceEvents);

      if (!validation.input || !taxValidation.parsedSteps) {
        return {
          ...currentState,
          churchTaxRate: nextRate,
          formValues: nextFormValues,
        };
      }

      const result = calculateProjection(
        createProjectionInput(
          validation.input,
          getRelationshipOption(currentState.relationshipId),
          currentState.surplusToRepayment,
          taxValidation.parsedSteps,
          currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
          currentState.bulletLoan,
          currentState.lenderIsTenant,
          currentState.tenantRentFromExternalFunds,
          maintenanceValidation.parsedEvents,
          currentState.bulletLoanReinvest,
          currentState.founderPaysSetupCost,
          currentState.donorCount,
          currentState.erbersatzInstallment,
        ),
      );

      return {
        ...currentState,
        churchTaxRate: nextRate,
        formValues: nextFormValues,
        result,
      };
    });
  }

  function handleSurplusToggle(checked) {
    setState((currentState) => {
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        surplusToRepayment: checked,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                checked,
                nextTaxValidation.parsedSteps,
                currentState.comparePaysRealEstateTax,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleCompareRealEstateTaxToggle(checked) {
    setState((currentState) => {
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        comparePaysRealEstateTax: checked,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                checked,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleIncludeRealEstateToggle(checked) {
    setState((currentState) => {
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, checked, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        includeRealEstate: checked,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                checked ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleCompareTypeChange(type) {
    setState((currentState) => ({
      ...currentState,
      compareType: type,
    }));
  }

  function handleIncludeDistributionsToggle(checked) {
    setState((currentState) => {
      const nextValidation = validateFormValues(
        getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, checked),
        currentState.bulletLoan,
      );
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        includeDistributions: checked,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleBundeslandChange(name) {
    const bl = BUNDESLAENDER.find((b) => b.name === name) ?? null;
    setState((currentState) => {
      const nextFormValues = bl
        ? { ...currentState.formValues, realEstateTaxRate: String(bl.rate) }
        : currentState.formValues;
      const nextValidation = validateFormValues(getEffectiveFormValues(nextFormValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        bundesland: name || null,
        formValues: nextFormValues,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
                currentState.depreciationMethod,
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleDepreciationMethodChange(nextMethod) {
    setState((currentState) => {
      const nextDepreciationMethod = nextMethod === "degressive" ? "degressive" : "linear";
      const nextState = { ...currentState, depreciationMethod: nextDepreciationMethod };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleEtfTypeChange(nextType) {
    setState((currentState) => {
      const etfTypeValue = nextType === "distributing" ? "distributing" : "accumulating";
      const nextState = { ...currentState, etfType: etfTypeValue };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleEtfDistributionYieldChange(nextYield) {
    setState((currentState) => {
      const nextState = { ...currentState, etfDistributionYield: nextYield };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleCustomDistributionSplitToggle(checked) {
    setState((currentState) => {
      const nextState = { ...currentState, useCustomDistributionSplit: checked };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleDestinatarGuenstigerpruefungToggle(checked) {
    setState((currentState) => {
      const nextState = { ...currentState, destinatarUseGuenstigerpruefung: checked };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleDestinatarPersonalTaxRateChange(value) {
    setState((currentState) => {
      const nextState = { ...currentState, destinatarPersonalTaxRate: value };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleDirectSharesToggle(checked) {
    setState((currentState) => {
      const nextState = { ...currentState, includeDirectShares: checked };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleDirectShareFieldChange(field, value) {
    setState((currentState) => {
      const nextState = { ...currentState, [field]: value };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleSonderAfa7bToggle(checked) {
    setState((currentState) => {
      const nextState = { ...currentState, includeSonderAfa7b: checked };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleLivingAreaChange(value) {
    setState((currentState) => {
      const nextState = { ...currentState, livingAreaSqm: value };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleConfigFieldChange(field, value) {
    setState((currentState) => {
      const nextState = { ...currentState, [field]: value };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleAddDestinatarProfile() {
    setState((currentState) => {
      const nextProfiles = [
        ...currentState.destinatarProfiles,
        {
          name: `Destinatär ${currentState.destinatarProfiles.length + 1}`,
          allowance: "1000",
          ratio: "1",
          personalTaxRate: "",
        },
      ];
      const nextState = { ...currentState, destinatarProfiles: nextProfiles };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleDestinatarProfileChange(index, field, value) {
    setState((currentState) => {
      const nextProfiles = currentState.destinatarProfiles.map((p, i) =>
        i === index ? { ...p, [field]: value } : p,
      );
      const nextState = { ...currentState, destinatarProfiles: nextProfiles };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleRemoveDestinatarProfile(index) {
    setState((currentState) => {
      const nextProfiles = currentState.destinatarProfiles.filter((_, i) => i !== index);
      const nextState = { ...currentState, destinatarProfiles: nextProfiles };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleAddAdditionalEndowment() {
    setState((currentState) => {
      const nextEndowments = [
        ...currentState.additionalEndowments,
        { year: "5", amount: "50000", donor: 1 },
      ];
      const nextState = { ...currentState, additionalEndowments: nextEndowments };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleAdditionalEndowmentChange(index, field, value) {
    setState((currentState) => {
      const nextEndowments = currentState.additionalEndowments.map((item, i) =>
        i === index ? { ...item, [field]: field === "donor" ? Number(value) : value } : item,
      );
      const nextState = { ...currentState, additionalEndowments: nextEndowments };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleRemoveAdditionalEndowment(index) {
    setState((currentState) => {
      const nextEndowments = currentState.additionalEndowments.filter((_, i) => i !== index);
      const nextState = { ...currentState, additionalEndowments: nextEndowments };
      return {
        ...nextState,
        result: calculateResultFromConfig(toScenarioConfig(nextState)),
      };
    });
  }

  function handleTaxStepChange(index, field, value) {
    setState((currentState) => {
      const nextSteps = currentState.personalTaxSteps.map((step, i) =>
        i === index ? { ...step, [field]: value } : step,
      );
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(nextSteps);
      return {
        ...currentState,
        personalTaxSteps: nextSteps,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleAddTaxStep() {
    setState((currentState) => {
      const lastStep = currentState.personalTaxSteps[currentState.personalTaxSteps.length - 1];
      const lastFromYear = parseNumber(String(lastStep?.fromYear ?? "0")) ?? 0;
      const newStep = { fromYear: String(lastFromYear + 1), rate: lastStep?.rate ?? "42" };
      const nextSteps = [...currentState.personalTaxSteps, newStep];
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(nextSteps);
      return {
        ...currentState,
        personalTaxSteps: nextSteps,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleRemoveTaxStep(index) {
    setState((currentState) => {
      if (currentState.personalTaxSteps.length <= 1) return currentState;
      const nextSteps = currentState.personalTaxSteps.filter((_, i) => i !== index);
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(nextSteps);
      return {
        ...currentState,
        personalTaxSteps: nextSteps,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleLoanInterestStepChange(index, field, value) {
    setState((currentState) => {
      const nextSteps = currentState.loanInterestSteps.map((step, i) =>
        i === index ? { ...step, [field]: value } : step,
      );
      const nextValidation = validateFormValues(
        getEffectiveFormValues(
          currentState.formValues,
          currentState.includeRealEstate,
          currentState.includeDistributions,
        ),
        currentState.bulletLoan,
      );
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      const nextLoanInterestValidation = validateLoanInterestSteps(nextSteps);
      return {
        ...currentState,
        loanInterestSteps: nextSteps,
        result:
          nextValidation.input && nextTaxValidation.parsedSteps && nextLoanInterestValidation.parsedSteps
            ? calculateProjection(
                createProjectionInput(
                  nextValidation.input,
                  getRelationshipOption(currentState.relationshipId),
                  currentState.surplusToRepayment,
                  nextTaxValidation.parsedSteps,
                  currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                  currentState.bulletLoan,
                  currentState.lenderIsTenant,
                  currentState.tenantRentFromExternalFunds,
                  validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                  currentState.bulletLoanReinvest,
                  currentState.founderPaysSetupCost,
                  currentState.donorCount,
                  currentState.erbersatzInstallment,
                  nextLoanInterestValidation.parsedSteps,
                ),
              )
            : currentState.result,
      };
    });
  }

  function handleAddLoanInterestStep() {
    setState((currentState) => {
      const lastStep = currentState.loanInterestSteps[currentState.loanInterestSteps.length - 1];
      const lastFromYear = parseNumber(String(lastStep?.fromYear ?? "10")) ?? 10;
      const newStep = {
        fromYear: String(lastStep ? lastFromYear + 1 : 11),
        rate: lastStep?.rate ?? currentState.formValues.loanInterestRate ?? "4.0",
      };
      const nextSteps = [...currentState.loanInterestSteps, newStep];
      const nextValidation = validateFormValues(
        getEffectiveFormValues(
          currentState.formValues,
          currentState.includeRealEstate,
          currentState.includeDistributions,
        ),
        currentState.bulletLoan,
      );
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      const nextLoanInterestValidation = validateLoanInterestSteps(nextSteps);
      return {
        ...currentState,
        loanInterestSteps: nextSteps,
        result:
          nextValidation.input && nextTaxValidation.parsedSteps && nextLoanInterestValidation.parsedSteps
            ? calculateProjection(
                createProjectionInput(
                  nextValidation.input,
                  getRelationshipOption(currentState.relationshipId),
                  currentState.surplusToRepayment,
                  nextTaxValidation.parsedSteps,
                  currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                  currentState.bulletLoan,
                  currentState.lenderIsTenant,
                  currentState.tenantRentFromExternalFunds,
                  validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                  currentState.bulletLoanReinvest,
                  currentState.founderPaysSetupCost,
                  currentState.donorCount,
                  currentState.erbersatzInstallment,
                  nextLoanInterestValidation.parsedSteps,
                ),
              )
            : currentState.result,
      };
    });
  }

  function handleRemoveLoanInterestStep(index) {
    setState((currentState) => {
      const nextSteps = currentState.loanInterestSteps.filter((_, i) => i !== index);
      const nextValidation = validateFormValues(
        getEffectiveFormValues(
          currentState.formValues,
          currentState.includeRealEstate,
          currentState.includeDistributions,
        ),
        currentState.bulletLoan,
      );
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      const nextLoanInterestValidation = validateLoanInterestSteps(nextSteps);
      return {
        ...currentState,
        loanInterestSteps: nextSteps,
        result:
          nextValidation.input && nextTaxValidation.parsedSteps && nextLoanInterestValidation.parsedSteps
            ? calculateProjection(
                createProjectionInput(
                  nextValidation.input,
                  getRelationshipOption(currentState.relationshipId),
                  currentState.surplusToRepayment,
                  nextTaxValidation.parsedSteps,
                  currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                  currentState.bulletLoan,
                  currentState.lenderIsTenant,
                  currentState.tenantRentFromExternalFunds,
                  validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                  currentState.bulletLoanReinvest,
                  currentState.founderPaysSetupCost,
                  currentState.donorCount,
                  currentState.erbersatzInstallment,
                  nextLoanInterestValidation.parsedSteps,
                ),
              )
            : currentState.result,
      };
    });
  }

  function handleBulletLoanToggle(checked) {
    setState((currentState) => {
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), checked);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        bulletLoan: checked,
        // When switching off bullet loan, also reset show-return and reinvest
        bulletLoanShowReturn: checked ? currentState.bulletLoanShowReturn : false,
        bulletLoanReinvest: checked ? currentState.bulletLoanReinvest : false,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                checked,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                checked ? currentState.bulletLoanReinvest : false,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleBulletLoanShowReturnToggle(checked) {
    setState((currentState) => ({
      ...currentState,
      bulletLoanShowReturn: checked,
    }));
  }

  function handleBulletLoanReinvestToggle(checked) {
    setState((currentState) => {
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        bulletLoanReinvest: checked,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                checked,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleLenderTenantToggle(checked) {
    setState((currentState) => {
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      const nextTenantRentFromExternalFunds = checked
        ? currentState.tenantRentFromExternalFunds
        : false;
      return {
        ...currentState,
        lenderIsTenant: checked,
        tenantRentFromExternalFunds: nextTenantRentFromExternalFunds,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                checked,
                nextTenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleTenantRentFromExternalFundsToggle(checked) {
    setState((currentState) => {
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        tenantRentFromExternalFunds: checked,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                checked,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleFounderPaysSetupCostToggle(checked) {
    setState((currentState) => {
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        founderPaysSetupCost: checked,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(currentState.maintenanceEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                checked,
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleAddMaintenanceEvent() {
    setState((currentState) => {
      const nextEvents = [
        ...currentState.maintenanceEvents,
        { year: "1", amount: "5000", type: "full" },
      ];
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        maintenanceEvents: nextEvents,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(nextEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleRemoveMaintenanceEvent(index) {
    setState((currentState) => {
      const nextEvents = currentState.maintenanceEvents.filter((_, i) => i !== index);
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        maintenanceEvents: nextEvents,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(nextEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleMaintenanceEventChange(index, field, value) {
    setState((currentState) => {
      const nextEvents = currentState.maintenanceEvents.map((evt, i) =>
        i === index ? { ...evt, [field]: value } : evt,
      );
      const nextValidation = validateFormValues(getEffectiveFormValues(currentState.formValues, currentState.includeRealEstate, currentState.includeDistributions), currentState.bulletLoan);
      const nextTaxValidation = validatePersonalTaxSteps(currentState.personalTaxSteps);
      return {
        ...currentState,
        maintenanceEvents: nextEvents,
        result: nextValidation.input && nextTaxValidation.parsedSteps
          ? calculateProjection(
              createProjectionInput(
                nextValidation.input,
                getRelationshipOption(currentState.relationshipId),
                currentState.surplusToRepayment,
                nextTaxValidation.parsedSteps,
                currentState.includeRealEstate ? currentState.comparePaysRealEstateTax : false,
                currentState.bulletLoan,
                currentState.lenderIsTenant,
                currentState.tenantRentFromExternalFunds,
                validateMaintenanceEvents(nextEvents).parsedEvents,
                currentState.bulletLoanReinvest,
                currentState.founderPaysSetupCost,
                currentState.donorCount,
                currentState.erbersatzInstallment,
                validateLoanInterestSteps(currentState.loanInterestSteps).parsedSteps ?? [],
              ),
            )
          : currentState.result,
      };
    });
  }

  function handleOverviewYearChange(value) {
    setState((currentState) => ({
      ...currentState,
      selectedOverviewYear: value,
    }));
  }

  function handleScenarioNameInputChange(value) {
    setState((currentState) => ({
      ...currentState,
      scenarioNameInput: value,
    }));
  }

  function handleSaveScenario() {
    setState((currentState) => {
      const name = currentState.scenarioNameInput.trim();
      if (!name) return currentState;
      const config = normalizeConfig(toScenarioConfig(currentState));
      const nextScenario = { name, config };
      const nextScenarios = [
        ...currentState.scenarios.filter((scenario) => scenario.name !== name),
        nextScenario,
      ].sort((a, b) => a.name.localeCompare(b.name, "de"));
      return {
        ...currentState,
        scenarios: nextScenarios,
        activeScenarioName: name,
      };
    });
  }

  function handleLoadScenario(name) {
    setState((currentState) => {
      const scenario = currentState.scenarios.find((entry) => entry.name === name);
      if (!scenario) return currentState;
      const config = normalizeConfig(scenario.config);
      return {
        ...currentState,
        ...config,
        activeScenarioName: name,
        result: calculateResultFromConfig(config),
      };
    });
  }

  function handleDeleteScenario(name) {
    setState((currentState) => {
      const nextScenarios = currentState.scenarios.filter((scenario) => scenario.name !== name);
      return {
        ...currentState,
        scenarios: nextScenarios,
        activeScenarioName:
          currentState.activeScenarioName === name ? "" : currentState.activeScenarioName,
      };
    });
  }

  function handleExportScenariosJson() {
    const json = exportScenariosToJson(
      scenarios,
      toScenarioConfig({
        formValues,
        relationshipId,
        donorCount,
        erbersatzInstallment,
        surplusToRepayment,
        comparePaysRealEstateTax,
        bundesland,
        personalTaxSteps,
        selectedOverviewYear,
        includeRealEstate,
        includeDistributions,
        compareType,
        bulletLoan,
        bulletLoanShowReturn,
        bulletLoanReinvest,
        lenderIsTenant,
        tenantRentFromExternalFunds,
        founderPaysSetupCost,
        maintenanceEvents,
      }),
    );
    const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "familienstiftung-szenarien.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setScenarioImportNotice({
      type: "success",
      text: "Szenarien als JSON exportiert.",
    });
  }

  async function handleCopyShareLink() {
    const hash = encodeConfigToHash(
      toScenarioConfig({
        formValues,
        relationshipId,
        donorCount,
        erbersatzInstallment,
        churchTaxRate,
        surplusToRepayment,
        comparePaysRealEstateTax,
        bundesland,
        personalTaxSteps,
        selectedOverviewYear,
        includeRealEstate,
        includeDistributions,
        compareType,
        bulletLoan,
        bulletLoanShowReturn,
        bulletLoanReinvest,
        lenderIsTenant,
        tenantRentFromExternalFunds,
        founderPaysSetupCost,
        depreciationMethod,
        maintenanceEvents,
      }),
    );
    window.history.replaceState(null, "", hash);
    const shareUrl = `${window.location.origin}${window.location.pathname}${window.location.search}${hash}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setScenarioImportNotice({
        type: "success",
        text: "Teilbarer Link in der Adresszeile aktualisiert und kopiert.",
      });
    } catch {
      setScenarioImportNotice({
        type: "success",
        text: "Teilbarer Link in der Adresszeile aktualisiert.",
      });
    }
  }

  async function handleImportScenariosJson(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseImportedScenariosJson(text);
      if (parsed.error) {
        setScenarioImportNotice({ type: "error", text: parsed.error });
        return;
      }

      setState((currentState) => {
        const mergedByName = new Map(
          currentState.scenarios.map((scenario) => [scenario.name, scenario]),
        );
        for (const importedScenario of parsed.scenarios) {
          mergedByName.set(importedScenario.name, importedScenario);
        }
        const nextScenarios = [...mergedByName.values()].sort((a, b) =>
          a.name.localeCompare(b.name, "de"),
        );

        if (parsed.scenarios.length === 0 && parsed.current) {
          return {
            ...currentState,
            ...parsed.current,
            activeScenarioName: "",
            result: calculateResultFromConfig(parsed.current),
          };
        }

        return {
          ...currentState,
          scenarios: nextScenarios,
        };
      });

      const importedCount = parsed.scenarios.length;
      setScenarioImportNotice({
        type: "success",
        text:
          importedCount > 0
            ? `${importedCount} Szenario${importedCount === 1 ? "" : "en"} erfolgreich importiert.`
            : "Aktuelle Konfiguration erfolgreich importiert.",
      });
    } catch {
      setScenarioImportNotice({
        type: "error",
        text: "Die JSON-Datei konnte nicht gelesen werden.",
      });
    }
  }

  function handleApplyPreset(preset) {
    const normalized = normalizeConfig(preset.config);
    setState((currentState) => ({
      ...currentState,
      ...normalized,
      activeScenarioName: "",
      result: calculateResultFromConfig(normalized),
    }));
  }

  function handleFocusInvalidField(fieldId) {
    const element = document.getElementById(fieldId);
    if (!element) return;
    const details = element.closest("details");
    if (details && !details.open) {
      details.open = true;
    }
    if (typeof element.scrollIntoView === "function") {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    element.focus();
  }

  function handlePrint() {
    window.print();
  }

  function downloadCsvContent(csvContent, filename) {
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  const taxBreakdown = calculateTaxBreakdown(result, {
    compareType,
    includeRealEstate,
    churchTaxRate: churchTaxRate / 100,
  });

  function handleExportCsv() {
    const effectiveValues = getEffectiveFormValues(formValues, includeRealEstate);
    const assumptions = [
      ["Immobilie einbeziehen", includeRealEstate ? "Ja" : "Nein"],
      ["Vergleichsmodus", compareType],
      ...FIELD_DEFINITIONS.map((field) => [field.label, effectiveValues[field.id] ?? ""]),
    ];
    const csvContent = buildProjectionCsv(result.rows, {
      includeAssumptions: includeCsvAssumptions,
      assumptions,
      taxBreakdown,
    });
    downloadCsvContent(csvContent, "familienstiftung-vermoegensverlauf.csv");
  }

  function handleExportSensitivityCsv() {
    const matrix = calculateSensitivityMatrix2D(result.input, compareType, includeRealEstate);
    const csvContent = buildSensitivityCsv(
      sensitivityScenarios,
      matrix,
      result.input.projectionYears,
    );
    downloadCsvContent(csvContent, "familienstiftung-sensitivitaet.csv");
  }

  const wealthDiff =
    lastYear.foundationWealth +
    (result.input.loanAmount > 0 ? lastYear.personAssetPosition : 0) -
    getActiveCompareWealth(lastYear, compareType, includeRealEstate);

  return (
    <>
      <ServiceWorkerRegistration />
      <main className={styles.page}>
        <section className={styles.intro}>
          <div className={styles.introHeader}>
            <Image
              src="/logo.svg"
              alt="Logo Familienstiftung-Rechner"
              className={styles.logo}
              width={72}
              height={72}
              priority
            />
            <div>
              <h1 className={styles.introTitle}>Familienstiftung-Rechner</h1>
              <p className={styles.introText}>
                Dieser Next.js-Rechner bildet die Vermögens- und Ergebniswirkung für
                eine Familienstiftung und die darlehensgebende Person ab. Nach dem
                ersten Laden bleibt die PWA auch offline nutzbar.
              </p>
            </div>
          </div>
          <div className={styles.statusRow}>
            <span className={styles.statusBadge}>Offline-fähige PWA</span>
            <span className={styles.statusBadge}>Installierbar auf Mobil & Desktop</span>
          </div>
        </section>

        {importBannerVisible && (
          <div className={`${styles.importBanner} ${styles.noPrint}`} role="status">
            <span>Parameter aus GmbH-Kalkulator übernommen.</span>
            <button
              type="button"
              onClick={() => setImportBannerVisible(false)}
              className={styles.importBannerClose}
              aria-label="Hinweis schließen"
            >
              ×
            </button>
          </div>
        )}

        <section className={`${styles.panel} ${styles.noPrint}`}>
          <h2>Eingaben</h2>
          <div className={styles.fieldGroup}>
            <span className={styles.fieldLabel}>Schnellstart-Vorlagen</span>
            <div className={styles.bundeslandButtons}>
              {FOUNDATION_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() => handleApplyPreset(preset)}
                  className={styles.bundeslandButton}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <fieldset className={styles.radioFieldset}>
            <legend className={styles.fieldLabel}>Verwandtschaftsgruppe der Begünstigten</legend>
            <div className={styles.radioGroup}>
              {RELATIONSHIP_OPTIONS.map((option) => (
                <label key={option.id} className={styles.radioOption}>
                  <input
                    type="radio"
                    name="relationship"
                    value={option.id}
                    checked={relationshipId === option.id}
                    onChange={() => handleRelationshipChange(option.id)}
                    className={styles.radio}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
            <p className={styles.hint}>
              Für die Erstausstattung gilt die günstigste Steuerklasse aus dem Kreis der Begünstigten; der progressive Stufentarif (§ 19 ErbStG) und der pauschale Freibetrag werden daraus abgeleitet.
            </p>
          </fieldset>
          <div className={styles.checkboxRow}>
            <input
              id="twoDonors"
              type="checkbox"
              checked={donorCount === 2}
              onChange={(event) => handleDonorCountChange(event.target.checked)}
              className={styles.checkbox}
            />
            <label htmlFor="twoDonors" className={styles.checkboxLabel}>
              Zwei gleichberechtigte Stifter (z. B. beide Elternteile – Freibetrag &amp; Stufentarif je Stifter)
            </label>
          </div>
          <div className={styles.taxStepsSection}>
            <div className={styles.taxStepsHeader}>
              <span className={styles.fieldLabel}>Weitere Zustiftungen (optional)</span>
              <button
                type="button"
                onClick={handleAddAdditionalEndowment}
                className={styles.addStepButton}
              >
                + Zustiftung hinzufügen
              </button>
            </div>
            {(() => {
              const rel = getRelationshipOption(relationshipId);
              const plan = suggest10YearEndowmentPlan({
                projectionYears: result.input.projectionYears,
                allowance: rel.giftTaxAllowance,
                donorCount,
              });
              if (plan.length === 0) return null;
              return (
                <p className={styles.hint}>
                  Tipp (§ 14 ErbStG): Nach 10 Jahren erneuert sich der Freibetrag ({formatCurrency(rel.giftTaxAllowance * donorCount)}). Mögliche steuerfreie Termine:{" "}
                  {plan.map((p) => `Jahr ${p.year}`).join(", ")}.{" "}
                  <button
                    type="button"
                    onClick={() => {
                      const nextEndowments = plan.flatMap((p) =>
                        donorCount === 2
                          ? [
                              { year: String(p.year), amount: String(rel.giftTaxAllowance), donor: 1 },
                              { year: String(p.year), amount: String(rel.giftTaxAllowance), donor: 2 },
                            ]
                          : [{ year: String(p.year), amount: String(rel.giftTaxAllowance), donor: 1 }],
                      );
                      setState((currentState) => {
                        const nextState = { ...currentState, additionalEndowments: nextEndowments };
                        return {
                          ...nextState,
                          result: calculateResultFromConfig(toScenarioConfig(nextState)),
                        };
                      });
                    }}
                    className={styles.bundeslandButton}
                  >
                    10-Jahres-Plan übernehmen
                  </button>
                </p>
              );
            })()}
            {additionalEndowments.map((item, index) => (
              <div key={index} className={styles.taxStepRow}>
                <div className={styles.taxStepFields}>
                  <label htmlFor={`endowYear_${index}`} className={styles.taxStepLabel}>
                    Jahr
                  </label>
                  <input
                    id={`endowYear_${index}`}
                    type="number"
                    min="1"
                    max="50"
                    step="1"
                    value={item.year}
                    onChange={(event) =>
                      handleAdditionalEndowmentChange(index, "year", event.target.value)
                    }
                    className={styles.taxStepInput}
                  />
                  <label htmlFor={`endowAmount_${index}`} className={styles.taxStepLabel}>
                    Betrag (€)
                  </label>
                  <input
                    id={`endowAmount_${index}`}
                    type="number"
                    min="1"
                    step="1000"
                    value={item.amount}
                    onChange={(event) =>
                      handleAdditionalEndowmentChange(index, "amount", event.target.value)
                    }
                    className={styles.taxStepInput}
                  />
                  <label htmlFor={`endowDonor_${index}`} className={styles.taxStepLabel}>
                    Stifter
                  </label>
                  <select
                    id={`endowDonor_${index}`}
                    value={item.donor}
                    onChange={(event) =>
                      handleAdditionalEndowmentChange(index, "donor", event.target.value)
                    }
                    className={styles.taxStepInput}
                  >
                    <option value={1}>Stifter 1</option>
                    <option value={2}>Stifter 2</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAdditionalEndowment(index)}
                  className={styles.removeStepButton}
                  aria-label={`Zustiftung ${index + 1} entfernen`}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <div className={styles.checkboxRow}>
            <input
              id="erbersatzInstallment"
              type="checkbox"
              checked={erbersatzInstallment}
              onChange={(event) => handleErbersatzInstallmentToggle(event.target.checked)}
              className={styles.checkbox}
            />
            <label htmlFor="erbersatzInstallment" className={styles.checkboxLabel}>
              Erbersatzsteuer in 30 Jahresraten mit 5,5 % Verrentung (§ 24 ErbStG) statt Einmalzahlung
            </label>
          </div>
          <div className={styles.fieldGroup}>
            <label htmlFor="churchTaxRate" className={styles.fieldLabel}>
              Kirchensteuer auf private Kapitalerträge &amp; Ausschüttungen (§ 32d EStG)
            </label>
            <select
              id="churchTaxRate"
              value={churchTaxRate}
              onChange={(event) => handleChurchTaxChange(event.target.value)}
              className={styles.fieldInput}
            >
              <option value={0}>Keine Kirchensteuer (0 % → 26,375 %)</option>
              <option value={8}>8 % (Bayern / Baden-Württemberg → 27,819 %)</option>
              <option value={9}>9 % (übrige Bundesländer → 27,995 %)</option>
            </select>
          </div>
          <div className={styles.fieldGroup}>
            <label htmlFor="etfType" className={styles.fieldLabel}>
              ETF-Ertragsverwendung (Thesaurierend vs. Ausschüttend)
            </label>
            <select
              id="etfType"
              value={etfType}
              onChange={(event) => handleEtfTypeChange(event.target.value)}
              className={styles.fieldInput}
            >
              {ETF_TYPE_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          {etfType === "distributing" && (() => {
            const etfComp = calculateDistributingVsAccumulatingComparison(result.input, {
              compareType,
              includeRealEstate,
            });
            return (
              <div className={styles.fieldGroup}>
                <label htmlFor="etfDistributionYield" className={styles.fieldLabel}>
                  Ausschüttungsrendite p.a. (%)
                </label>
                <input
                  id="etfDistributionYield"
                  type="number"
                  min="0"
                  max="20"
                  step="0.1"
                  value={etfDistributionYield}
                  onChange={(event) => handleEtfDistributionYieldChange(event.target.value)}
                  className={styles.fieldInput}
                />
                <p className={styles.hint}>
                  Endvermögen-Differenz (Ausschüttend vs. Thesaurierend, Jahr {result.input.projectionYears}):{" "}
                  <strong>
                    Familie {etfComp.familyWealthDifference >= 0 ? "+" : "−"}
                    {formatCurrency(Math.abs(etfComp.familyWealthDifference))}
                  </strong>
                  {" | "}
                  <strong>
                    Vergleich {etfComp.compareWealthDifference >= 0 ? "+" : "−"}
                    {formatCurrency(Math.abs(etfComp.compareWealthDifference))}
                  </strong>
                </p>
              </div>
            );
          })()}
          {(() => {
            const compRatio = Math.max(0, parseNumber(comparisonEtfCostRatio) ?? 0.2) / 100;
            const terComp = calculateEtfCostComparison(result.input, {
              comparisonCostRatio: compRatio,
              compareType,
              includeRealEstate,
            });
            return (
              <div className={styles.fieldGroup}>
                <label htmlFor="comparisonEtfCostRatio" className={styles.fieldLabel}>
                  Vergleichs-TER ETF p.a. (%)
                </label>
                <input
                  id="comparisonEtfCostRatio"
                  type="number"
                  min="0"
                  max="5"
                  step="0.05"
                  value={comparisonEtfCostRatio}
                  onChange={(event) =>
                    handleConfigFieldChange("comparisonEtfCostRatio", event.target.value)
                  }
                  className={styles.fieldInput}
                />
                <p className={styles.hint}>
                  ETF-Kosten ({formatPercent(terComp.baseCostRatio * 100)} vs.{" "}
                  {formatPercent(terComp.comparisonCostRatio * 100)}):{" "}
                  <strong>{formatCurrency(terComp.baseTotalCost)}</strong> vs.{" "}
                  <strong>{formatCurrency(terComp.comparisonTotalCost)}</strong> — Endvermögens-Effekt
                  Familie:{" "}
                  <strong>
                    {terComp.familyWealthDifference >= 0 ? "+" : "−"}
                    {formatCurrency(Math.abs(terComp.familyWealthDifference))}
                  </strong>
                </p>
              </div>
            );
          })()}
          <div className={styles.checkboxRow}>
            <input
              id="includeDirectShares"
              type="checkbox"
              checked={includeDirectShares}
              onChange={(event) => handleDirectSharesToggle(event.target.checked)}
              className={styles.checkbox}
            />
            <label htmlFor="includeDirectShares" className={styles.checkboxLabel}>
              Direktaktien in der Stiftung (§ 8b KStG: 95 % Steuerbefreiung auf Veräußerungsgewinne &amp; Beteiligungen ≥ 10 %)
            </label>
          </div>
          {includeDirectShares && (
            <div className={styles.realEstateFields}>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="directShareAmount" className={styles.fieldLabel}>
                    Anlagebetrag Direktaktien (€)
                  </label>
                  <input
                    id="directShareAmount"
                    type="number"
                    min="0"
                    step="5000"
                    value={directShareAmount}
                    onChange={(event) =>
                      handleDirectShareFieldChange("directShareAmount", event.target.value)
                    }
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="directShareDividendYield" className={styles.fieldLabel}>
                    Dividendenrendite p.a. (%)
                  </label>
                  <input
                    id="directShareDividendYield"
                    type="number"
                    min="0"
                    max="30"
                    step="0.1"
                    value={directShareDividendYield}
                    onChange={(event) =>
                      handleDirectShareFieldChange("directShareDividendYield", event.target.value)
                    }
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="directSharePriceGrowth" className={styles.fieldLabel}>
                    Kurssteigerung p.a. (%)
                  </label>
                  <input
                    id="directSharePriceGrowth"
                    type="number"
                    min="0"
                    max="30"
                    step="0.1"
                    value={directSharePriceGrowth}
                    onChange={(event) =>
                      handleDirectShareFieldChange("directSharePriceGrowth", event.target.value)
                    }
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="directShareHoldingPercent" className={styles.fieldLabel}>
                    Beteiligungsquote (%)
                  </label>
                  <input
                    id="directShareHoldingPercent"
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={directShareHoldingPercent}
                    onChange={(event) =>
                      handleDirectShareFieldChange("directShareHoldingPercent", event.target.value)
                    }
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <p className={styles.hint}>
                § 8b KStG: Veräußerungsgewinne sind zu 95 % steuerfrei; Dividenden sind ab 10 %
                Beteiligung zu 95 % KSt-befreit (darunter 100 % KSt-pflichtig). Gewerbesteuerliche
                Hinzurechnung gilt bei Beteiligungen unter 15 % (§ 9 Nr. 2a GewStG).
              </p>
            </div>
          )}
          <div className={styles.checkboxRow}>
            <input
              id="includeRealEstate"
              type="checkbox"
              checked={includeRealEstate}
              onChange={(event) => handleIncludeRealEstateToggle(event.target.checked)}
              className={styles.checkbox}
            />
            <label htmlFor="includeRealEstate" className={styles.checkboxLabel}>
              Immobilie in die Rechnung einbeziehen
            </label>
          </div>
          <div className={styles.checkboxRow}>
            <input
              id="includeDistributions"
              type="checkbox"
              checked={includeDistributions}
              onChange={(event) => handleIncludeDistributionsToggle(event.target.checked)}
              className={styles.checkbox}
            />
            <label htmlFor="includeDistributions" className={styles.checkboxLabel}>
              Destinatärszahlungen einbeziehen (jährliche Ausschüttungen an Begünstigte, § 20 Abs. 1 Nr. 9 EStG)
            </label>
          </div>
          {(() => {
            const renderField = (field) => {
              const isInvalid = validation.invalidIds.includes(field.id);
              return (
                <div key={field.id}>
                  <label
                    htmlFor={field.id}
                    className={styles.fieldLabel}
                    title={field.helpText ?? undefined}
                  >
                    {field.label}
                  </label>
                  <input
                    id={field.id}
                    type="number"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={formValues[field.id]}
                    onChange={(event) => handleFieldChange(field.id, event.target.value)}
                    className={`${styles.fieldInput} ${isInvalid ? styles.fieldInputInvalid : ""}`.trim()}
                    aria-invalid={isInvalid}
                    required
                  />
                  {(field.id === "foundationEtfPartialExemption" ||
                    field.id === "privateEtfPartialExemption") && (
                    <div className={styles.bundeslandButtons}>
                      {[0, 15, 30, 80].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleFieldChange(field.id, String(preset))}
                          className={`${styles.bundeslandButton} ${
                            Number(formValues[field.id]) === preset ? styles.bundeslandButtonActive : ""
                          }`.trim()}
                        >
                          {preset} %
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            };

            const nonRealEstateFields = FIELD_DEFINITIONS.filter(
              (f) =>
                !f.realEstate &&
                !f.distribution &&
                !f.selfUse &&
                !(f.id === "loanRepaymentRate" && bulletLoan) &&
                !(f.conditionalField === "bulletLoan" && !bulletLoan),
            );
            const foundingFieldIds = new Set(["initialCapital", "foundationSetupCost"]);
            const foundingFields = nonRealEstateFields.filter((f) => foundingFieldIds.has(f.id));
            const planningFields = nonRealEstateFields.filter((f) => !foundingFieldIds.has(f.id));

            const realEstateFields = FIELD_DEFINITIONS.filter((f) => f.realEstate);
            const distributionFields = FIELD_DEFINITIONS.filter((f) => f.distribution);

            return (
              <>
                <div className={styles.inputSection}>
                  <h3 className={styles.inputSectionTitle}>Gründung</h3>
                  <div className={styles.grid}>
                    {foundingFields.map(renderField)}
                  </div>
                  <div className={styles.checkboxRow}>
                    <input
                      id="founderPaysSetupCost"
                      type="checkbox"
                      checked={founderPaysSetupCost}
                      onChange={(event) => handleFounderPaysSetupCostToggle(event.target.checked)}
                      className={styles.checkbox}
                    />
                    <label htmlFor="founderPaysSetupCost" className={styles.checkboxLabel}>
                      Gründungskosten vom Stifter/Darlehensgeber getragen (nicht von der Stiftung)
                    </label>
                  </div>
                </div>
                <div className={styles.inputSection}>
                  <h3 className={styles.inputSectionTitle}>Laufende Parameter</h3>
                  <div className={styles.grid}>
                    {planningFields.map(renderField)}
                  </div>
                </div>
                {includeRealEstate && (
                  <div className={styles.realEstateFields}>
                    <div className={styles.bundeslandRow}>
                      <label htmlFor="bundesland" className={styles.fieldLabel}>
                        Bundesland (setzt Grunderwerbsteuer-Satz)
                      </label>
                      <select
                        id="bundesland"
                        value={bundesland ?? ""}
                        onChange={(event) => handleBundeslandChange(event.target.value)}
                        className={styles.fieldInput}
                      >
                        <option value="">— Manuell eingeben —</option>
                        {BUNDESLAENDER.map((bl) => (
                          <option key={bl.name} value={bl.name}>
                            {bl.name} ({bl.rate} %)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={styles.bundeslandRow}>
                      <label htmlFor="depreciationMethod" className={styles.fieldLabel}>
                        AfA-Methode (§ 7 EStG)
                      </label>
                      <select
                        id="depreciationMethod"
                        value={depreciationMethod}
                        onChange={(event) => handleDepreciationMethodChange(event.target.value)}
                        className={styles.fieldInput}
                      >
                        {DEPRECIATION_METHOD_OPTIONS.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={styles.checkboxRow}>
                      <input
                        id="includeSonderAfa7b"
                        type="checkbox"
                        checked={includeSonderAfa7b}
                        onChange={(event) => handleSonderAfa7bToggle(event.target.checked)}
                        className={styles.checkbox}
                      />
                      <label htmlFor="includeSonderAfa7b" className={styles.checkboxLabel}>
                        Sonder-AfA Mietwohnungsneubau (§ 7b EStG: 5 % p.a. für 4 Jahre)
                      </label>
                    </div>
                    {includeSonderAfa7b && (() => {
                      const sqm = Math.max(0, parseNumber(livingAreaSqm) ?? 0);
                      const costPerSqm = sqm > 0 ? result.input.buildingValue / sqm : 0;
                      const exceedsLimit = sqm > 0 && costPerSqm > 5200;
                      return (
                        <div className={styles.fieldGroup}>
                          <label htmlFor="livingAreaSqm" className={styles.fieldLabel}>
                            Wohnfläche (m²)
                          </label>
                          <input
                            id="livingAreaSqm"
                            type="number"
                            min="1"
                            step="5"
                            value={livingAreaSqm}
                            onChange={(event) => handleLivingAreaChange(event.target.value)}
                            className={styles.fieldInput}
                          />
                          {exceedsLimit && (
                            <p className={styles.validationMessage}>
                              Hinweis (§ 7b EStG): Baukosten {formatCurrency(costPerSqm)}/m² überschreiten
                              die Obergrenze von 5.200 €/m² — keine Sonder-AfA möglich.
                            </p>
                          )}
                        </div>
                      );
                    })()}
                    <div className={styles.grid}>
                      <div className={styles.fieldGroup}>
                        <label htmlFor="remainingUsefulLifeYears" className={styles.fieldLabel}>
                          Kürzere Restnutzungsdauer (Jahre, optional)
                        </label>
                        <input
                          id="remainingUsefulLifeYears"
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          placeholder="Standard-AfA"
                          value={remainingUsefulLifeYears}
                          onChange={(event) =>
                            handleConfigFieldChange("remainingUsefulLifeYears", event.target.value)
                          }
                          className={styles.fieldInput}
                        />
                        <p className={styles.hint}>
                          Hinweis (§ 7 Abs. 4 Satz 2 EStG): Für eine kürzere Restnutzungsdauer
                          verlangt das Finanzamt ein entsprechendes Gutachten.
                        </p>
                      </div>
                      <div className={styles.fieldGroup}>
                        <label htmlFor="inventoryValue" className={styles.fieldLabel}>
                          Separater Inventarpreis, z. B. Küche (€, GrESt-frei)
                        </label>
                        <input
                          id="inventoryValue"
                          type="number"
                          min="0"
                          step="1000"
                          value={inventoryValue}
                          onChange={(event) =>
                            handleConfigFieldChange("inventoryValue", event.target.value)
                          }
                          className={styles.fieldInput}
                        />
                      </div>
                      <div className={styles.fieldGroup}>
                        <label htmlFor="inventoryUsefulLifeYears" className={styles.fieldLabel}>
                          Nutzungsdauer Inventar (Jahre)
                        </label>
                        <input
                          id="inventoryUsefulLifeYears"
                          type="number"
                          min="1"
                          max="50"
                          step="1"
                          value={inventoryUsefulLifeYears}
                          onChange={(event) =>
                            handleConfigFieldChange("inventoryUsefulLifeYears", event.target.value)
                          }
                          className={styles.fieldInput}
                        />
                      </div>
                      <div className={styles.fieldGroup}>
                        <label htmlFor="annualRunningPropertyCost" className={styles.fieldLabel}>
                          Nicht umlagefähige laufende Immobilienkosten p.a. (€)
                        </label>
                        <input
                          id="annualRunningPropertyCost"
                          type="number"
                          min="0"
                          step="100"
                          value={annualRunningPropertyCost}
                          onChange={(event) =>
                            handleConfigFieldChange("annualRunningPropertyCost", event.target.value)
                          }
                          className={styles.fieldInput}
                        />
                      </div>
                    </div>
                    {/* Gesamter Immobilienwert + Slider */}
                    <div className={styles.propertyValueSection}>
                      <h3 className={styles.inputSectionTitle}>Immobilienwert</h3>
                      <div>
                        <label htmlFor="propertyTotal" className={styles.fieldLabel}>
                          Gesamter Immobilienwert (€)
                        </label>
                        <input
                          id="propertyTotal"
                          type="number"
                          min="0"
                          step="1000"
                          value={propertyTotalStr}
                          onChange={(event) => {
                            const val = event.target.value;
                            setPropertyTotalStr(val);
                            const total = parseFloat(val) || 0;
                            const building = Math.round((total * buildingRatio) / 100);
                            const land = total - building;
                            handleRealEstateValuesChange(String(building), String(land));
                          }}
                          className={styles.fieldInput}
                        />
                      </div>
                      <div className={styles.propertySliderSection}>
                        <div className={styles.propertySliderValues}>
                          <span>
                            <strong>Gebäudewert:</strong>{" "}
                            {formatCurrency(Math.round(((parseFloat(propertyTotalStr) || 0) * buildingRatio) / 100))}
                          </span>
                          <span>
                            <strong>Grundstückswert:</strong>{" "}
                            {formatCurrency(Math.round(((parseFloat(propertyTotalStr) || 0) * (100 - buildingRatio)) / 100))}
                          </span>
                        </div>
                        <input
                          type="range"
                          id="buildingRatioSlider"
                          min="0"
                          max="100"
                          step="1"
                          value={buildingRatio}
                          onChange={(event) => {
                            const ratio = Number(event.target.value);
                            setBuildingRatio(ratio);
                            const total = parseFloat(propertyTotalStr) || 0;
                            const building = Math.round((total * ratio) / 100);
                            const land = total - building;
                            handleRealEstateValuesChange(String(building), String(land));
                          }}
                          className={styles.propertySlider}
                        />
                        <div className={styles.propertySliderEndLabels}>
                          <span>0 % Gebäude</span>
                          <span>100 % Gebäude</span>
                        </div>
                      </div>
                    </div>
                    {/* Remaining real estate fields (without buildingValue and landValue) */}
                    <div className={styles.grid}>
                      {realEstateFields
                        .filter((f) => f.id !== "buildingValue" && f.id !== "landValue")
                        .map(renderField)}
                    </div>
                  </div>
                )}
                {includeDistributions && (
                  <div className={styles.inputSection}>
                    <h3 className={styles.inputSectionTitle}>Destinatärszahlungen</h3>
                    <div className={styles.grid}>
                      {distributionFields.map(renderField)}
                    </div>
                    <div className={styles.checkboxRow}>
                      <input
                        id="destinatarUseGuenstigerpruefung"
                        type="checkbox"
                        checked={destinatarUseGuenstigerpruefung}
                        onChange={(event) =>
                          handleDestinatarGuenstigerpruefungToggle(event.target.checked)
                        }
                        className={styles.checkbox}
                      />
                      <label htmlFor="destinatarUseGuenstigerpruefung" className={styles.checkboxLabel}>
                        Günstigerprüfung (§ 32d Abs. 6 EStG) anwenden (niedrigerer persönlicher Steuersatz statt Abgeltungsteuer)
                      </label>
                    </div>
                    {destinatarUseGuenstigerpruefung && !useCustomDistributionSplit && (
                      <div className={styles.fieldGroup}>
                        <label htmlFor="destinatarPersonalTaxRate" className={styles.fieldLabel}>
                          Persönlicher Steuersatz der Destinatäre (%)
                        </label>
                        <input
                          id="destinatarPersonalTaxRate"
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          value={destinatarPersonalTaxRate}
                          onChange={(event) =>
                            handleDestinatarPersonalTaxRateChange(event.target.value)
                          }
                          className={styles.fieldInput}
                        />
                      </div>
                    )}
                    <div className={styles.checkboxRow}>
                      <input
                        id="useCustomDistributionSplit"
                        type="checkbox"
                        checked={useCustomDistributionSplit}
                        onChange={(event) =>
                          handleCustomDistributionSplitToggle(event.target.checked)
                        }
                        className={styles.checkbox}
                      />
                      <label htmlFor="useCustomDistributionSplit" className={styles.checkboxLabel}>
                        Ausschüttung optimiert auf Familienmitglieder aufteilen (Freibeträge zuerst füllen)
                      </label>
                    </div>
                    {useCustomDistributionSplit && (() => {
                      const parsedProfiles = validateDestinatarProfiles(destinatarProfiles).parsedProfiles;
                      const splitPreview = calculateOptimalDistributionSplit({
                        totalGross: result.input.annualDistribution,
                        beneficiaries: parsedProfiles,
                        taxRate: result.input.destinatarTaxRate,
                        useGuenstigerpruefung: destinatarUseGuenstigerpruefung,
                      });
                      return (
                        <div className={styles.taxStepsSection}>
                          <div className={styles.taxStepsHeader}>
                            <span className={styles.fieldLabel}>Begünstigte &amp; Freibeträge</span>
                            <button
                              type="button"
                              onClick={handleAddDestinatarProfile}
                              className={styles.addStepButton}
                            >
                              + Destinatär hinzufügen
                            </button>
                          </div>
                          {destinatarProfiles.map((profile, index) => (
                            <div key={index} className={styles.taxStepRow}>
                              <div className={styles.taxStepFields}>
                                <label htmlFor={`destName_${index}`} className={styles.taxStepLabel}>
                                  Name
                                </label>
                                <input
                                  id={`destName_${index}`}
                                  type="text"
                                  value={profile.name}
                                  onChange={(event) =>
                                    handleDestinatarProfileChange(index, "name", event.target.value)
                                  }
                                  className={styles.taxStepInput}
                                />
                                <label htmlFor={`destAllowance_${index}`} className={styles.taxStepLabel}>
                                  Freibetrag (€)
                                </label>
                                <input
                                  id={`destAllowance_${index}`}
                                  type="number"
                                  min="0"
                                  step="100"
                                  value={profile.allowance}
                                  onChange={(event) =>
                                    handleDestinatarProfileChange(index, "allowance", event.target.value)
                                  }
                                  className={styles.taxStepInput}
                                />
                                <label htmlFor={`destRatio_${index}`} className={styles.taxStepLabel}>
                                  Quote
                                </label>
                                <input
                                  id={`destRatio_${index}`}
                                  type="number"
                                  min="0"
                                  step="0.5"
                                  value={profile.ratio}
                                  onChange={(event) =>
                                    handleDestinatarProfileChange(index, "ratio", event.target.value)
                                  }
                                  className={styles.taxStepInput}
                                />
                                {destinatarUseGuenstigerpruefung && (
                                  <>
                                    <label htmlFor={`destTax_${index}`} className={styles.taxStepLabel}>
                                      Pers. Steuersatz (%)
                                    </label>
                                    <input
                                      id={`destTax_${index}`}
                                      type="number"
                                      min="0"
                                      max="100"
                                      step="0.5"
                                      placeholder="25"
                                      value={profile.personalTaxRate ?? ""}
                                      onChange={(event) =>
                                        handleDestinatarProfileChange(
                                          index,
                                          "personalTaxRate",
                                          event.target.value,
                                        )
                                      }
                                      className={styles.taxStepInput}
                                    />
                                  </>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveDestinatarProfile(index)}
                                className={styles.removeStepButton}
                                aria-label={`Destinatär ${index + 1} entfernen`}
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                          {splitPreview.allocations.length > 0 && (
                            <p className={styles.hint}>
                              Optimale Aufteilung:{" "}
                              {splitPreview.allocations
                                .map((a) => `${a.name}: ${formatCurrency(a.gross)} (Steuer ${formatCurrency(a.tax)})`)
                                .join(" · ")}{" "}
                              — Steuerersparnis gegenüber Gleichverteilung:{" "}
                              <strong>{formatCurrency(splitPreview.taxSaving)} p.a.</strong>
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </>
            );
          })()}
          <div className={styles.taxStepsSection}>
            <span className={styles.fieldLabel}>Persönlicher Steuersatz des Darlehensgebers (%)</span>
            <p className={styles.hint}>
              Für jede Periode den Startzeitraum (ab welchem Jahr) und den zugehörigen Steuersatz eingeben.
              Die zuletzt passende Periode gilt für alle nachfolgenden Jahre.
            </p>
            {personalTaxSteps.map((step, index) => {
              const isInvalidStep = taxStepsValidation.invalidIndices.includes(index);
              return (
                <div key={index} className={styles.taxStepRow}>
                  <div className={styles.taxStepField}>
                    <label htmlFor={`taxStepFrom_${index}`} className={styles.taxStepLabel}>Ab Jahr</label>
                    <input
                      id={`taxStepFrom_${index}`}
                      type="number"
                      min="1"
                      step="1"
                      value={step.fromYear}
                      onChange={(event) => handleTaxStepChange(index, "fromYear", event.target.value)}
                      className={`${styles.fieldInput} ${isInvalidStep ? styles.fieldInputInvalid : ""}`.trim()}
                      aria-invalid={isInvalidStep}
                      required
                    />
                  </div>
                  <div className={styles.taxStepField}>
                    <label htmlFor={`taxStepRate_${index}`} className={styles.taxStepLabel}>Steuersatz (%)</label>
                    <input
                      id={`taxStepRate_${index}`}
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={step.rate}
                      onChange={(event) => handleTaxStepChange(index, "rate", event.target.value)}
                      className={`${styles.fieldInput} ${isInvalidStep ? styles.fieldInputInvalid : ""}`.trim()}
                      aria-invalid={isInvalidStep}
                      required
                    />
                  </div>
                  {personalTaxSteps.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTaxStep(index)}
                      className={styles.taxStepRemoveButton}
                    >
                      Entfernen
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={handleAddTaxStep}
              className={styles.taxStepAddButton}
            >
              + Periode hinzufügen
            </button>
          </div>
          <div className={styles.taxStepsSection}>
            <span className={styles.fieldLabel}>
              Optionale Zinssatz-Staffel für Anschlussfinanzierung (%)
            </span>
            <p className={styles.hint}>
              Ohne Einträge gilt dauerhaft der Basis-Darlehenszinssatz. Mit Einträgen gilt ab dem
              jeweiligen Jahr der angegebene Anschlusszins.
            </p>
            {loanInterestSteps.map((step, index) => {
              const isInvalidStep = loanInterestStepsValidation.invalidIndices.includes(index);
              return (
                <div key={index} className={styles.taxStepRow}>
                  <div className={styles.taxStepField}>
                    <label htmlFor={`loanInterestStepFrom_${index}`} className={styles.taxStepLabel}>
                      Ab Jahr
                    </label>
                    <input
                      id={`loanInterestStepFrom_${index}`}
                      type="number"
                      min="1"
                      step="1"
                      value={step.fromYear}
                      onChange={(event) =>
                        handleLoanInterestStepChange(index, "fromYear", event.target.value)
                      }
                      className={`${styles.fieldInput} ${isInvalidStep ? styles.fieldInputInvalid : ""}`.trim()}
                      aria-invalid={isInvalidStep}
                      required
                    />
                  </div>
                  <div className={styles.taxStepField}>
                    <label htmlFor={`loanInterestStepRate_${index}`} className={styles.taxStepLabel}>
                      Zinssatz (% p.a.)
                    </label>
                    <input
                      id={`loanInterestStepRate_${index}`}
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={step.rate}
                      onChange={(event) =>
                        handleLoanInterestStepChange(index, "rate", event.target.value)
                      }
                      className={`${styles.fieldInput} ${isInvalidStep ? styles.fieldInputInvalid : ""}`.trim()}
                      aria-invalid={isInvalidStep}
                      required
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveLoanInterestStep(index)}
                    className={styles.taxStepRemoveButton}
                  >
                    Entfernen
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              onClick={handleAddLoanInterestStep}
              className={styles.taxStepAddButton}
            >
              + Zinsperiode hinzufügen
            </button>
          </div>
          <p className={styles.hint}>Leere oder ungültige Eingaben werden rot markiert.</p>
          <ScenarioManager
            scenarioNameInput={scenarioNameInput}
            onScenarioNameInputChange={handleScenarioNameInputChange}
            onSaveScenario={handleSaveScenario}
            onExportScenariosJson={handleExportScenariosJson}
            onImportScenariosJson={handleImportScenariosJson}
            onCopyShareLink={handleCopyShareLink}
            scenarioFileInputRef={scenarioFileInputRef}
            scenarioImportNotice={scenarioImportNotice}
            scenarios={scenarios}
            activeScenarioName={activeScenarioName}
            onLoadScenario={handleLoadScenario}
            onDeleteScenario={handleDeleteScenario}
          />
          <div className={styles.checkboxRow}>
            <input
              id="bulletLoan"
              type="checkbox"
              checked={bulletLoan}
              onChange={(event) => handleBulletLoanToggle(event.target.checked)}
              className={styles.checkbox}
            />
            <label htmlFor="bulletLoan" className={styles.checkboxLabel}>
              Endfälliges Darlehen (keine laufende Tilgung, volle Rückzahlung am Laufzeitende)
            </label>
          </div>
          {bulletLoan && (
            <div className={styles.checkboxRow}>
              <input
                id="bulletLoanShowReturn"
                type="checkbox"
                checked={bulletLoanShowReturn}
                onChange={(event) => handleBulletLoanShowReturnToggle(event.target.checked)}
                className={styles.checkbox}
              />
              <label htmlFor="bulletLoanShowReturn" className={styles.checkboxLabel}>
                Netto-Gesamtrückfluss anzeigen (Kapital + Zinsen − Steuer auf Zinsen)
              </label>
            </div>
          )}
          {bulletLoan && (
            <div className={styles.checkboxRow}>
              <input
                id="bulletLoanReinvest"
                type="checkbox"
                checked={bulletLoanReinvest}
                onChange={(event) => handleBulletLoanReinvestToggle(event.target.checked)}
                className={styles.checkbox}
              />
              <label htmlFor="bulletLoanReinvest" className={styles.checkboxLabel}>
                Wiederanlage: Nur zurückgezahltes Darlehen + Netto-Zinsen (nach Steuer) neu in die Stiftung anlegen – ETFs bleiben investiert
              </label>
            </div>
          )}
          {!bulletLoan && (
            <div className={styles.checkboxRow}>
              <input
                id="surplusToRepayment"
                type="checkbox"
                checked={surplusToRepayment}
                onChange={(event) => handleSurplusToggle(event.target.checked)}
                className={styles.checkbox}
              />
              <label htmlFor="surplusToRepayment" className={styles.checkboxLabel}>
                Jährlichen Liquiditätsüberschuss als Sondertilgung verwenden
              </label>
            </div>
          )}
          {includeRealEstate && (
            <div className={styles.checkboxRow}>
              <input
                id="lenderIsTenant"
                type="checkbox"
                checked={lenderIsTenant}
                onChange={(event) => handleLenderTenantToggle(event.target.checked)}
                className={styles.checkbox}
              />
              <label htmlFor="lenderIsTenant" className={styles.checkboxLabel}>
                Darlehensgeber als Mieter annehmen
              </label>
            </div>
          )}
          {includeRealEstate && lenderIsTenant && (
            <div className={styles.checkboxRow}>
              <input
                id="tenantRentFromExternalFunds"
                type="checkbox"
                checked={tenantRentFromExternalFunds}
                onChange={(event) => handleTenantRentFromExternalFundsToggle(event.target.checked)}
                className={styles.checkbox}
              />
              <label htmlFor="tenantRentFromExternalFunds" className={styles.checkboxLabel}>
                Miete aus externen Mitteln zahlen (nicht aus Vermögen der Person)
              </label>
            </div>
          )}
          {includeRealEstate && (
            <fieldset className={styles.radioFieldset}>
              <legend className={styles.fieldLabel}>Vergleichsparameter</legend>
              <p className={styles.hint}>
                Wählen Sie, womit die Stiftung verglichen werden soll.
              </p>
              <div className={styles.radioGroup}>
                <label className={styles.radioOption}>
                  <input
                    type="radio"
                    name="compareType"
                    value="rental"
                    checked={compareType === "rental"}
                    onChange={() => handleCompareTypeChange("rental")}
                    className={styles.radio}
                  />
                  <span>Privatvermietung (mit AfA, Mieteinnahmen versteuert)</span>
                </label>
                <label className={styles.radioOption}>
                  <input
                    type="radio"
                    name="compareType"
                    value="etfOnly"
                    checked={compareType === "etfOnly"}
                    onChange={() => handleCompareTypeChange("etfOnly")}
                    className={styles.radio}
                  />
                  <span>Gleiches Kapital, nur ETF (keine Immobilie)</span>
                </label>
                <label className={styles.radioOption}>
                  <input
                    type="radio"
                    name="compareType"
                    value="selfUse"
                    checked={compareType === "selfUse"}
                    onChange={() => handleCompareTypeChange("selfUse")}
                    className={styles.radio}
                  />
                  <span>Selbstnutzung (keine AfA, keine Mieteinnahmen; kein Mietvorteil — fairer Vergleich)</span>
                </label>
              </div>
              {compareType !== "etfOnly" && (
                <div className={styles.checkboxRow}>
                  <input
                    id="comparePaysRealEstateTax"
                    type="checkbox"
                    checked={comparePaysRealEstateTax}
                    onChange={(event) => handleCompareRealEstateTaxToggle(event.target.checked)}
                    className={styles.checkbox}
                  />
                  <label htmlFor="comparePaysRealEstateTax" className={styles.checkboxLabel}>
                    Vergleichsvermögen zahlt Grunderwerbsteuer
                  </label>
                </div>
              )}
            </fieldset>
          )}
          {includeRealEstate && compareType === "selfUse" && (
            <div className={styles.inputSection}>
              <h3 className={styles.inputSectionTitle}>KfW-Förderkredit (Selbstnutzung)</h3>
              <p className={styles.hint}>
                Bei Selbstnutzung kann ein KfW-Förderkredit zu sehr günstigen Konditionen aufgenommen werden.
                Der Kreditbetrag verbleibt als Investitionskapital in ETFs; jährliche Tilgung und Zinsen
                werden als Abfluss berücksichtigt. Bei Betrag 0 hat der KfW-Kredit keinen Einfluss.
              </p>
              <div className={styles.grid}>
                {FIELD_DEFINITIONS.filter((f) => f.selfUse).map((field) => {
                  const isInvalid = validation.invalidIds.includes(field.id);
                  return (
                    <div key={field.id}>
                      <label
                        htmlFor={field.id}
                        className={styles.fieldLabel}
                      >
                        {field.label}
                      </label>
                      <input
                        id={field.id}
                        type="number"
                        min={field.min}
                        max={field.max}
                        step={field.step}
                        value={formValues[field.id]}
                        onChange={(event) => handleFieldChange(field.id, event.target.value)}
                        className={`${styles.fieldInput} ${isInvalid ? styles.fieldInputInvalid : ""}`.trim()}
                        aria-invalid={isInvalid}
                        required
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {includeRealEstate && (
            <div className={styles.taxStepsSection}>
              <span className={styles.fieldLabel}>Ereignisse: Instandhaltung</span>
              <p className={styles.hint}>
                Einmalige Instandhaltungskosten eintragen, die in einem bestimmten Jahr anfallen.
                Wählen Sie, ob die Kosten steuerlich sofort voll abzugsfähig sind oder gemäß § 82b EStDV gleichmäßig auf bis zu 5 Jahre verteilt werden.
                Eine Umlage auf den Mieter ist nicht vorgesehen.
              </p>
              {maintenanceEvents.map((evt, index) => {
                const isInvalid = maintenanceValidation.invalidIndices.includes(index);
                return (
                  <div key={index} className={styles.taxStepRow}>
                    <div className={styles.taxStepField}>
                      <label htmlFor={`maintYear_${index}`} className={styles.taxStepLabel}>Jahr</label>
                      <input
                        id={`maintYear_${index}`}
                        type="number"
                        min="1"
                        step="1"
                        value={evt.year}
                        onChange={(event) => handleMaintenanceEventChange(index, "year", event.target.value)}
                        className={`${styles.fieldInput} ${isInvalid ? styles.fieldInputInvalid : ""}`.trim()}
                        aria-invalid={isInvalid}
                        required
                      />
                    </div>
                    <div className={styles.taxStepField}>
                      <label htmlFor={`maintAmount_${index}`} className={styles.taxStepLabel}>Betrag (€)</label>
                      <input
                        id={`maintAmount_${index}`}
                        type="number"
                        min="0.01"
                        step="100"
                        value={evt.amount}
                        onChange={(event) => handleMaintenanceEventChange(index, "amount", event.target.value)}
                        className={`${styles.fieldInput} ${isInvalid ? styles.fieldInputInvalid : ""}`.trim()}
                        aria-invalid={isInvalid}
                        required
                      />
                    </div>
                    <div className={styles.taxStepField}>
                      <label htmlFor={`maintType_${index}`} className={styles.taxStepLabel}>Steuerliche Behandlung</label>
                      <select
                        id={`maintType_${index}`}
                        value={evt.type}
                        onChange={(event) => handleMaintenanceEventChange(index, "type", event.target.value)}
                        className={styles.fieldInput}
                      >
                        <option value="full">Voll abzugsfähig (Sofortabzug)</option>
                        <option value="spread">Verteilung auf bis zu 5 Jahre (§ 82b EStDV)</option>
                      </select>
                    </div>
                    {evt.type === "spread" && (
                      <div className={styles.taxStepField}>
                        <label htmlFor={`maintSpreadYears_${index}`} className={styles.taxStepLabel}>Verteilungsjahre (1–5)</label>
                        <input
                          id={`maintSpreadYears_${index}`}
                          type="number"
                          min="1"
                          max="5"
                          step="1"
                          value={evt.spreadYears ?? "5"}
                          onChange={(event) => handleMaintenanceEventChange(index, "spreadYears", event.target.value)}
                          className={`${styles.fieldInput} ${isInvalid ? styles.fieldInputInvalid : ""}`.trim()}
                          aria-invalid={isInvalid}
                          required
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveMaintenanceEvent(index)}
                      className={styles.taxStepRemoveButton}
                    >
                      Entfernen
                    </button>
                  </div>
                );
              })}
              {hasInvalidMaintenanceEvents && (
                <p className={styles.validationMessage}>
                  Bitte korrigieren Sie die rot markierten Instandhaltungseinträge (Jahr ≥ 1, Betrag &gt; 0, Verteilungsjahre 1–5).
                </p>
              )}
              {result.acquisitionMaintenanceExceeded && (
                <p className={styles.validationMessage}>
                  Hinweis (§ 6 Abs. 1 Nr. 1a EStG): Instandhaltungen in den ersten 3 Jahren (
                  {formatCurrency(result.acquisitionMaintenanceFirst3YearsTotal)}) überschreiten die
                  15-%-Grenze ({formatCurrency(result.acquisitionMaintenanceLimit)}) um{" "}
                  {formatCurrency(result.acquisitionMaintenanceExcessAmount)} und werden als
                  anschaffungsnahe Herstellungskosten über die AfA abgeschrieben.
                </p>
              )}
              <button
                type="button"
                onClick={handleAddMaintenanceEvent}
                className={styles.taxStepAddButton}
              >
                + Instandhaltung hinzufügen
              </button>
            </div>
          )}
          <p className={styles.hint}>
            {bulletLoan
              ? `Endfälliges Darlehen: Während der Laufzeit (${result.input.loanTermYears} Jahre) werden nur Zinsen auf die volle Darlehenssumme gezahlt; die Tilgung erfolgt als Einmalzahlung am Laufzeitende.`
              : "Annahme: Die Tilgung erfolgt jährlich als konstanter Prozentsatz vom ursprünglichen Darlehensbetrag; die Zinsen fallen auf die jeweilige Restschuld an."}{" "}
            Die Erbersatzsteuer (§ 1 Abs. 1 Nr. 4 ErbStG) wird alle
            30 Jahre auf Basis des Nettovermögens berechnet: 2 fiktive Kinder
            (Freibetrag je {formatCurrency(ERBERSATZ_CHILD_ALLOWANCE)}, progressiver
            Stufentarif Steuerklasse {ERBERSATZ_TAX_CLASS} gem. § 19 ErbStG). Die Zahlung
            erfolgt in 30 gleichen Jahresraten an das Finanzamt (§ 24 ErbStG).
          </p>
        </section>

        {hasInvalidFields || hasInvalidTaxSteps || hasInvalidLoanInterestSteps ? (
          <div className={styles.validationMessage} role="alert">
            <p>
              Bitte korrigieren Sie die rot markierten Eingaben. Bis dahin bleiben
              die zuletzt gültigen Ergebnisse sichtbar.
            </p>
            <ul className={styles.validationList}>
              {invalidFields.map((field) => (
                <li key={field.id}>
                  <button
                    type="button"
                    onClick={() => handleFocusInvalidField(field.id)}
                    className={styles.validationJumpButton}
                  >
                    {field.label}
                  </button>
                </li>
              ))}
              {hasInvalidTaxSteps && (
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      handleFocusInvalidField(
                        `taxStepFrom_${taxStepsValidation.invalidIndices[0] ?? 0}`,
                      )
                    }
                    className={styles.validationJumpButton}
                  >
                    Persönlicher Steuersatz des Darlehensgebers
                  </button>
                </li>
              )}
              {hasInvalidLoanInterestSteps && (
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      handleFocusInvalidField(
                        `loanInterestStepFrom_${loanInterestStepsValidation.invalidIndices[0] ?? 0}`,
                      )
                    }
                    className={styles.validationJumpButton}
                  >
                    Zinssatz-Staffel für Anschlussfinanzierung
                  </button>
                </li>
              )}
            </ul>
          </div>
        ) : null}

        <SummaryCardsSection
          cards={cards}
          onExportCsv={handleExportCsv}
          onExportSensitivityCsv={handleExportSensitivityCsv}
          onPrint={handlePrint}
          includeCsvAssumptions={includeCsvAssumptions}
          onIncludeCsvAssumptionsChange={setIncludeCsvAssumptions}
        />

        <ScenarioComparisonPanel
          scenarios={scenarios}
          compareScenarioName={selectedCompareScenario ? selectedCompareScenario.name : ""}
          onCompareScenarioChange={setCompareScenarioName}
          activeScenarioName={activeScenarioName}
          activeMetrics={activeScenarioMetrics}
          compareMetrics={compareScenarioMetricsResult}
        />

        {result.propertyExitComparison && (
          <section className={styles.panel}>
            <h2>Immobilien-Verkaufsvergleich (§ 23 EStG) – Jahr {result.propertyExitComparison.exitYear}</h2>
            <p className={styles.hint}>
              {result.propertyExitComparison.isPrivateTaxFree
                ? "Nach Ablauf der 10-jährigen Spekulationsfrist ist der private Veräußerungsgewinn steuerfrei (§ 23 EStG), während in der Stiftung KSt + SolZ auf den Gewinn über dem Buchwert anfallen."
                : "Innerhalb der 10-jährigen Spekulationsfrist unterliegt auch der private Veräußerungsgewinn der Einkommensteuer."}
            </p>
            <div className={styles.cards}>
              <article className={styles.card}>
                <h3 className={styles.cardTitle}>Nettoerlös Stiftung</h3>
                <div className={styles.value}>
                  {formatCurrency(result.propertyExitComparison.foundationNetProceeds)}
                </div>
                <div>
                  Verkaufspreis {formatCurrency(result.propertyExitComparison.salePrice)} − Steuer{" "}
                  {formatCurrency(result.propertyExitComparison.foundationCapitalGainsTax)} (Buchwert{" "}
                  {formatCurrency(result.propertyExitComparison.foundationBookValue)})
                </div>
              </article>
              <article className={styles.card}>
                <h3 className={styles.cardTitle}>Nettoerlös Privat (§ 23 EStG)</h3>
                <div className={styles.value}>
                  {formatCurrency(result.propertyExitComparison.privateNetProceeds)}
                </div>
                <div>
                  Steuer:{" "}
                  {formatCurrency(result.propertyExitComparison.privateCapitalGainsTax)}{" "}
                  {result.propertyExitComparison.isPrivateTaxFree
                    ? "(steuerfrei nach 10 Jahren)"
                    : "(innerhalb Spekulationsfrist)"}
                </div>
              </article>
            </div>
          </section>
        )}

        {includeRealEstate && result.propertyValue > 0 && (() => {
          const saleAnalysis = calculateBestPropertySaleYear(result);
          if (!saleAnalysis || saleAnalysis.yearlySales.length === 0) return null;
          const allVals = saleAnalysis.yearlySales.flatMap((s) => [
            s.foundationWealthAfterSale,
            s.privateWealthAfterSale,
          ]);
          const minVal = Math.min(...allVals);
          const maxVal = Math.max(...allVals);
          const range = Math.max(1, maxVal - minVal);
          const w = 720;
          const h = 200;
          const pad = 28;
          const toX = (idx) =>
            pad +
            (saleAnalysis.yearlySales.length <= 1
              ? 0
              : (idx / (saleAnalysis.yearlySales.length - 1)) * (w - 2 * pad));
          const toY = (val) => h - pad - ((val - minVal) / range) * (h - 2 * pad);
          const fPath = saleAnalysis.yearlySales
            .map((s, idx) => `${idx === 0 ? "M" : "L"}${toX(idx).toFixed(1)},${toY(s.foundationWealthAfterSale).toFixed(1)}`)
            .join(" ");
          const pPath = saleAnalysis.yearlySales
            .map((s, idx) => `${idx === 0 ? "M" : "L"}${toX(idx).toFixed(1)},${toY(s.privateWealthAfterSale).toFixed(1)}`)
            .join(" ");

          return (
            <section className={styles.panel}>
              <h2>Optimales Verkaufsjahr Immobilie (§ 23 EStG)</h2>
              <p className={styles.hint}>
                Gesamtvermögen nach fiktivem Immobilienverkauf (abzüglich Veräußerungssteuer) je
                Verkaufsjahr. Privat entfällt die Steuer ab Jahr 11 (Ende der 10-jährigen
                Spekulationsfrist).
              </p>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Bestes Verkaufsjahr Stiftungspfad</h3>
                  <div className={styles.value}>
                    Jahr {saleAnalysis.bestFoundationYear?.year}
                  </div>
                  <div>
                    Vermögen nach Verkauf:{" "}
                    <strong>{formatCurrency(saleAnalysis.bestFoundationYear?.wealth ?? 0)}</strong>
                  </div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Bestes Verkaufsjahr Privat</h3>
                  <div className={styles.value}>
                    Jahr {saleAnalysis.bestPrivateYear?.year}
                  </div>
                  <div>
                    Vermögen nach Verkauf:{" "}
                    <strong>{formatCurrency(saleAnalysis.bestPrivateYear?.wealth ?? 0)}</strong>
                  </div>
                </article>
              </div>
              <svg
                viewBox={`0 0 ${w} ${h}`}
                className={styles.chartSvg}
                role="img"
                aria-label="Vermögen nach Immobilienverkauf je Verkaufsjahr"
              >
                <path d={fPath} fill="none" stroke="#0f766e" strokeWidth="2.5" />
                <path d={pPath} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeDasharray="5 4" />
              </svg>
            </section>
          );
        })()}

        <SensitivityPanel
          projectionYears={result.input.projectionYears}
          sensitivityScenarios={sensitivityScenarios}
          sensitivityMatrix={calculateSensitivityMatrix2D(
            result.input,
            compareType,
            includeRealEstate,
          )}
        />

        {(() => {
          const parsedGoalYear = Math.max(
            1,
            Math.min(result.input.projectionYears, Math.round(parseNumber(goalSeekYear) ?? 15)),
          );
          const effectiveParam =
            !includeRealEstate && goalSeekParam === "monthlyRent" ? "initialCapital" : goalSeekParam;
          const goalSeek = findBreakEvenGoalSeek(result.input, {
            targetYear: parsedGoalYear,
            parameter: /** @type {"initialCapital" | "monthlyRent" | "etfReturnRate"} */ (effectiveParam),
            compareType,
            includeRealEstate,
          });
          const formattedValue = !goalSeek.found
            ? "Nicht erreichbar"
            : effectiveParam === "etfReturnRate"
              ? formatPercent((goalSeek.value ?? 0) * 100)
              : formatCurrency(goalSeek.value ?? 0);
          return (
            <section className={styles.panel}>
              <h2>Zielwertsuche für Break-Even</h2>
              <p className={styles.hint}>
                Findet per Bisektion den kleinsten Wert für Startkapital, Miete oder ETF-Rendite,
                mit dem Stiftung + Privatperson den Vergleichspfad im Zieljahr erreichen.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="goalSeekParam" className={styles.fieldLabel}>
                    Zielparameter
                  </label>
                  <select
                    id="goalSeekParam"
                    value={effectiveParam}
                    onChange={(event) => setGoalSeekParam(event.target.value)}
                    className={styles.fieldInput}
                  >
                    <option value="initialCapital">Startkapital (€)</option>
                    {includeRealEstate && <option value="monthlyRent">Monatliche Miete (€)</option>}
                    <option value="etfReturnRate">ETF-Rendite p.a. (%)</option>
                  </select>
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="goalSeekYear" className={styles.fieldLabel}>
                    Zieljahr (Break-Even)
                  </label>
                  <input
                    id="goalSeekYear"
                    type="number"
                    min="1"
                    max={result.input.projectionYears}
                    step="1"
                    value={goalSeekYear}
                    onChange={(event) => setGoalSeekYear(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Erforderlicher Mindestwert (Jahr {parsedGoalYear})</h3>
                  <div className={styles.value}>{formattedValue}</div>
                  {goalSeek.found && goalSeek.value !== null && (
                    <button
                      type="button"
                      onClick={() =>
                        handleFieldChange(
                          effectiveParam,
                          effectiveParam === "etfReturnRate"
                            ? (goalSeek.value * 100).toFixed(2)
                            : String(Math.ceil(goalSeek.value)),
                        )
                      }
                      className={styles.addStepButton}
                    >
                      Mindestwert übernehmen
                    </button>
                  )}
                </article>
              </div>
            </section>
          );
        })()}

        {(() => {
          const refinancing = calculateRefinancingBreakEven({
            remainingPrincipal: Math.max(0, parseNumber(refinancePrincipal) ?? 0),
            currentRate: Math.max(0, parseNumber(refinanceCurrentRate) ?? 0) / 100,
            newRate: Math.max(0, parseNumber(refinanceNewRate) ?? 0) / 100,
            remainingYears: Math.max(1, parseNumber(refinanceYears) ?? 1),
            prepaymentPenalty: Math.max(0, parseNumber(refinancePenalty) ?? 0),
          });
          return (
            <section className={styles.panel}>
              <h2>Umschuldungs-Break-Even (Vorfälligkeitsentschädigung)</h2>
              <p className={styles.hint}>
                Vergleicht die Zinsersparnis eines neuen Darlehens mit der Vorfälligkeitsentschädigung
                über die Restlaufzeit.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="refinancePrincipal" className={styles.fieldLabel}>
                    Restschuld (€)
                  </label>
                  <input
                    id="refinancePrincipal"
                    type="number"
                    min="0"
                    step="1000"
                    value={refinancePrincipal}
                    onChange={(event) => setRefinancePrincipal(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="refinanceCurrentRate" className={styles.fieldLabel}>
                    Aktueller Zinssatz (%)
                  </label>
                  <input
                    id="refinanceCurrentRate"
                    type="number"
                    min="0"
                    max="20"
                    step="0.1"
                    value={refinanceCurrentRate}
                    onChange={(event) => setRefinanceCurrentRate(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="refinanceNewRate" className={styles.fieldLabel}>
                    Neuer Zinssatz (%)
                  </label>
                  <input
                    id="refinanceNewRate"
                    type="number"
                    min="0"
                    max="20"
                    step="0.1"
                    value={refinanceNewRate}
                    onChange={(event) => setRefinanceNewRate(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="refinanceYears" className={styles.fieldLabel}>
                    Restlaufzeit (Jahre)
                  </label>
                  <input
                    id="refinanceYears"
                    type="number"
                    min="1"
                    max="40"
                    step="1"
                    value={refinanceYears}
                    onChange={(event) => setRefinanceYears(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="refinancePenalty" className={styles.fieldLabel}>
                    Vorfälligkeitsentschädigung (€)
                  </label>
                  <input
                    id="refinancePenalty"
                    type="number"
                    min="0"
                    step="500"
                    value={refinancePenalty}
                    onChange={(event) => setRefinancePenalty(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Amortisationsjahr</h3>
                  <div className={styles.value}>
                    {refinancing.paysBack ? `Jahr ${refinancing.paybackYear}` : "Keine Amortisation"}
                  </div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Zinsersparnis gesamt</h3>
                  <div className={styles.value}>{formatCurrency(refinancing.interestSavings)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Netto-Vorteil nach Entschädigung</h3>
                  <div className={styles.value}>{formatCurrency(refinancing.netSavings)}</div>
                </article>
              </div>
            </section>
          );
        })()}

        {(() => {
          const parsedLocations = comparisonLocations.map((loc) => ({
            label: loc.label,
            gewStMultiplier: Math.max(0, (parseNumber(loc.gewStMultiplier) ?? 400) / 100),
            bundeslandName: loc.bundeslandName,
          }));
          const locationResult = calculateLocationComparison(result.input, parsedLocations, {
            compareType,
            includeRealEstate,
          });
          return (
            <section className={styles.panel}>
              <h2>Standortvergleich (Gewerbesteuer-Hebesatz &amp; Grunderwerbsteuer)</h2>
              <p className={styles.hint}>
                Vergleicht bis zu 4 Standorte anhand von Hebesatz und Bundesland-Grunderwerbsteuer auf das
                Familien-Endvermögen in Jahr {result.input.projectionYears}.
              </p>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Standort</th>
                      <th>Bundesland</th>
                      <th>Hebesatz (%)</th>
                      <th>GrESt</th>
                      <th>Familienvermögen</th>
                      <th>Vorteil vs. Vergleich</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonLocations.map((loc, idx) => {
                      const row = locationResult.rows[idx];
                      const isBest =
                        locationResult.bestLocation &&
                        row &&
                        locationResult.bestLocation.label === row.label &&
                        locationResult.bestLocation.familyWealth === row.familyWealth;
                      return (
                        <tr key={idx}>
                          <td>
                            <input
                              type="text"
                              aria-label={`Standort ${idx + 1} Name`}
                              value={loc.label}
                              onChange={(event) =>
                                setComparisonLocations((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, label: event.target.value } : item,
                                  ),
                                )
                              }
                              className={styles.fieldInput}
                            />
                          </td>
                          <td>
                            <select
                              aria-label={`Standort ${idx + 1} Bundesland`}
                              value={loc.bundeslandName}
                              onChange={(event) =>
                                setComparisonLocations((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, bundeslandName: event.target.value } : item,
                                  ),
                                )
                              }
                              className={styles.fieldInput}
                            >
                              {BUNDESLAENDER.map((bl) => (
                                <option key={bl.name} value={bl.name}>
                                  {bl.name} ({formatPercent(bl.rate)})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              max="900"
                              step="10"
                              aria-label={`Standort ${idx + 1} Hebesatz`}
                              value={loc.gewStMultiplier}
                              onChange={(event) =>
                                setComparisonLocations((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, gewStMultiplier: event.target.value } : item,
                                  ),
                                )
                              }
                              className={styles.fieldInput}
                            />
                          </td>
                          <td>{row ? formatPercent(row.propertyTransferTaxRate * 100) : "–"}</td>
                          <td>
                            {row ? formatCurrency(row.familyWealth) : "–"}
                            {isBest ? " (Optimal)" : ""}
                          </td>
                          <td>{row ? formatCurrency(row.wealthAdvantage) : "–"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })()}

        {(() => {
          const erbsTiming = calculateErbersatzTimingAnalysis(result.input, {
            extraDistributionPerYear: Math.max(0, parseNumber(erbsTimingExtra) ?? 0),
            windowYears: Math.max(1, parseNumber(erbsTimingWindow) ?? 5),
          });
          return (
            <section className={styles.panel}>
              <h2>Erbersatzsteuer-Timing (Ausschüttung vor 30-Jahres-Stichtag)</h2>
              <p className={styles.hint}>
                Prüft, wie zusätzliche Ausschüttungen vor jedem 30-Jahres-Stichtag die Bemessungsgrundlage der
                Erbersatzsteuer senken und ob dies die zusätzliche Destinatärsteuer übersteigt.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="erbsTimingExtra" className={styles.fieldLabel}>
                    Zusätzl. Ausschüttung p.a. (€)
                  </label>
                  <input
                    id="erbsTimingExtra"
                    type="number"
                    min="0"
                    step="1000"
                    value={erbsTimingExtra}
                    onChange={(event) => setErbsTimingExtra(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="erbsTimingWindow" className={styles.fieldLabel}>
                    Jahre vor Stichtag
                  </label>
                  <input
                    id="erbsTimingWindow"
                    type="number"
                    min="1"
                    max="29"
                    step="1"
                    value={erbsTimingWindow}
                    onChange={(event) => setErbsTimingWindow(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Erbersatzsteuer-Ersparnis</h3>
                  <div className={styles.value}>{formatCurrency(erbsTiming.erbersatzSavings)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Zusätzliche Ausschüttungssteuer</h3>
                  <div className={styles.value}>{formatCurrency(erbsTiming.additionalDistributionTax)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Netto-Effekt Familienvermögen</h3>
                  <div className={styles.value}>{formatCurrency(erbsTiming.netFamilyAdvantage)}</div>
                </article>
              </div>
            </section>
          );
        })()}

        {(() => {
          const defaultTotalCap = (result.input.initialCapital || 0) + (result.input.loanAmount || 0);
          const effectiveTotalCap =
            loanRatioTotalCapital.trim() !== ""
              ? Math.max(0, parseNumber(loanRatioTotalCapital) ?? defaultTotalCap)
              : defaultTotalCap;
          const loanRatio = calculateLoanToEndowmentRatioAnalysis(result.input, {
            totalCapital: effectiveTotalCap,
          });
          return (
            <section className={styles.panel}>
              <h2>Stifterdarlehen vs. Zustiftung (Quotenoptimierung)</h2>
              <p className={styles.hint}>
                Vergleicht die Aufteilung des Gesamtkapitals in Darlehen (keine Schenkungsteuer, Zinsertrag beim
                Stifter) und Zustiftung (Schenkungsteuer oberhalb Freibetrag) in 10-%-Schritten.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="loanRatioTotalCapital" className={styles.fieldLabel}>
                    Gesamtkapital (€, leer = Startkapital + Darlehen)
                  </label>
                  <input
                    id="loanRatioTotalCapital"
                    type="number"
                    min="0"
                    step="10000"
                    placeholder={String(Math.round(defaultTotalCap))}
                    value={loanRatioTotalCapital}
                    onChange={(event) => setLoanRatioTotalCapital(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Optimale Darlehensquote</h3>
                  <div className={styles.value}>{loanRatio.bestEntry.loanRatioPct} %</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Maximales Familienvermögen</h3>
                  <div className={styles.value}>{formatCurrency(loanRatio.bestEntry.totalFamilyWealth)}</div>
                </article>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Darlehensquote</th>
                      <th>Darlehen</th>
                      <th>Zustiftung</th>
                      <th>Schenkungsteuer</th>
                      <th>Familienvermögen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loanRatio.entries.map((entry) => (
                      <tr key={entry.loanRatioPct}>
                        <td>
                          {entry.loanRatioPct} %
                          {entry.loanRatioPct === loanRatio.bestEntry.loanRatioPct ? " (Optimal)" : ""}
                        </td>
                        <td>{formatCurrency(entry.loanAmount)}</td>
                        <td>{formatCurrency(entry.endowmentAmount)}</td>
                        <td>{formatCurrency(entry.giftTax)}</td>
                        <td>{formatCurrency(entry.totalFamilyWealth)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })()}

        {includeRealEstate && (() => {
          const parsedGrowthRate = Math.max(0, parseNumber(rentGrowthPct) ?? 0) / 100;
          const parsedStepYear = Math.max(1, Math.round(parseNumber(rentStepYear) ?? 5));
          const parsedStepMonthly = Math.max(0, parseNumber(rentStepMonthly) ?? 0);
          const rentSteps = [{ year: parsedStepYear, monthlyRent: parsedStepMonthly }];
          const rentSim = calculateProjection({
            ...result.input,
            rentModel: rentModelOption,
            rentGrowthRate: parsedGrowthRate,
            rentSteps,
          });
          const rentYear10 = calculateYearlyRent({
            baseMonthlyRent: result.input.monthlyRent,
            year: Math.min(10, result.input.projectionYears),
            rentModel: rentModelOption,
            rentGrowthRate: parsedGrowthRate,
            inflationRate: result.input.inflationRate,
            rentSteps,
          });
          const rentLast = rentSim.rows[rentSim.rows.length - 1] ?? null;
          const rentFamilyWealth = (rentLast?.foundationWealth ?? 0) + (rentLast?.personAssetPosition ?? 0);
          return (
            <section className={styles.panel}>
              <h2>Mietmodell-Vergleich (Wachstum, Indexmiete &amp; Staffelmiete)</h2>
              <p className={styles.hint}>
                Vergleicht die Mietentwicklung über feste Wachstumsrate, an die Inflation gekoppelte
                Indexmiete oder eine Staffelmiete ab einem Stichtagsjahr.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="rentModelOption" className={styles.fieldLabel}>
                    Mietmodell
                  </label>
                  <select
                    id="rentModelOption"
                    value={rentModelOption}
                    onChange={(event) => setRentModelOption(event.target.value)}
                    className={styles.fieldInput}
                  >
                    <option value="growth">Wachstumsrate</option>
                    <option value="index">Indexmiete (Inflationsrate)</option>
                    <option value="stepped">Staffelmiete</option>
                  </select>
                </div>
                {rentModelOption === "growth" && (
                  <div className={styles.fieldGroup}>
                    <label htmlFor="rentGrowthPct" className={styles.fieldLabel}>
                      Mietsteigerung p.a. (%)
                    </label>
                    <input
                      id="rentGrowthPct"
                      type="number"
                      min="0"
                      max="15"
                      step="0.1"
                      value={rentGrowthPct}
                      onChange={(event) => setRentGrowthPct(event.target.value)}
                      className={styles.fieldInput}
                    />
                  </div>
                )}
                {rentModelOption === "stepped" && (
                  <>
                    <div className={styles.fieldGroup}>
                      <label htmlFor="rentStepYear" className={styles.fieldLabel}>
                        Staffel ab Jahr
                      </label>
                      <input
                        id="rentStepYear"
                        type="number"
                        min="1"
                        max="50"
                        step="1"
                        value={rentStepYear}
                        onChange={(event) => setRentStepYear(event.target.value)}
                        className={styles.fieldInput}
                      />
                    </div>
                    <div className={styles.fieldGroup}>
                      <label htmlFor="rentStepMonthly" className={styles.fieldLabel}>
                        Neue Monatsmiete (€)
                      </label>
                      <input
                        id="rentStepMonthly"
                        type="number"
                        min="0"
                        step="50"
                        value={rentStepMonthly}
                        onChange={(event) => setRentStepMonthly(event.target.value)}
                        className={styles.fieldInput}
                      />
                    </div>
                  </>
                )}
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>
                    Jahresmiete (Jahr {Math.min(10, result.input.projectionYears)})
                  </h3>
                  <div className={styles.value}>{formatCurrency(rentYear10)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>
                    Familienvermögen (Jahr {result.input.projectionYears})
                  </h3>
                  <div className={styles.value}>{formatCurrency(rentFamilyWealth)}</div>
                </article>
              </div>
            </section>
          );
        })()}

        {(() => {
          const donorAge = Math.max(0, Math.min(100, parseNumber(usufructDonorAge) ?? 60));
          const annualYield = Math.max(0, parseNumber(usufructAnnualYield) ?? 0);
          const usufructCalc = calculateUsufructValue({
            donorAge,
            annualYield,
            giftValue: result.input.initialCapital,
          });
          const usufructSim = calculateProjection({
            ...result.input,
            usufruct: { enabled: true, donorAge, annualYield },
          });
          const giftTaxSaving = Math.max(0, (result.giftTax ?? 0) - (usufructSim.giftTax ?? 0));
          return (
            <section className={styles.panel}>
              <h2>Schenkung mit Vorbehaltsnießbrauch (§ 14 BewG)</h2>
              <p className={styles.hint}>
                Der kapitalisierte Nießbrauchswert (Lebensalter × Jahresertrag, begrenzt nach § 16 BewG)
                mindert die Schenkungsteuer-Bemessungsgrundlage; der Ertrag fließt bis zum Laufzeitende an
                den Schenker.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="usufructDonorAge" className={styles.fieldLabel}>
                    Alter des Schenkers (Jahre)
                  </label>
                  <input
                    id="usufructDonorAge"
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={usufructDonorAge}
                    onChange={(event) => setUsufructDonorAge(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="usufructAnnualYield" className={styles.fieldLabel}>
                    Jährlicher Nießbrauchsertrag (€)
                  </label>
                  <input
                    id="usufructAnnualYield"
                    type="number"
                    min="0"
                    step="1000"
                    value={usufructAnnualYield}
                    onChange={(event) => setUsufructAnnualYield(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Vervielfältiger (§ 14 BewG)</h3>
                  <div className={styles.value}>{usufructCalc.multiplier.toFixed(2)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Kapitalisierter Nießbrauch</h3>
                  <div className={styles.value}>{formatCurrency(usufructCalc.capitalizedValue)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Schenkungsteuer-Ersparnis</h3>
                  <div className={styles.value}>{formatCurrency(giftTaxSaving)}</div>
                </article>
              </div>
            </section>
          );
        })()}

        {(() => {
          const costDetails = calculateCostDetailsBreakdown({
            notary: Math.max(0, parseNumber(costNotary) ?? 0),
            supervisoryAuthority: Math.max(0, parseNumber(costSupervisory) ?? 0),
            taxAdviser: Math.max(0, parseNumber(costTaxAdviser) ?? 0),
            annualAccounts: Math.max(0, parseNumber(costAnnualAccounts) ?? 0),
            bankFees: Math.max(0, parseNumber(costBankFees) ?? 0),
            costInflationRate: Math.max(0, parseNumber(costInflationPct) ?? 0) / 100,
            years: result.input.projectionYears,
          });
          return (
            <section className={styles.panel}>
              <h2>Gründungs- und Verwaltungskosten im Detail</h2>
              <p className={styles.hint}>
                Schlüsselt einmalige Gründungskosten (Notar, Stiftungsaufsicht) und laufende
                Verwaltungskosten (Steuerberater, Jahresabschluss, Bankgebühren) inkl. Kosteninflation auf.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="costNotary" className={styles.fieldLabel}>
                    Notar (€, einmalig)
                  </label>
                  <input
                    id="costNotary"
                    type="number"
                    min="0"
                    step="100"
                    value={costNotary}
                    onChange={(event) => setCostNotary(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="costSupervisory" className={styles.fieldLabel}>
                    Stiftungsaufsicht (€, einmalig)
                  </label>
                  <input
                    id="costSupervisory"
                    type="number"
                    min="0"
                    step="100"
                    value={costSupervisory}
                    onChange={(event) => setCostSupervisory(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="costTaxAdviser" className={styles.fieldLabel}>
                    Steuerberater (€ p.a.)
                  </label>
                  <input
                    id="costTaxAdviser"
                    type="number"
                    min="0"
                    step="100"
                    value={costTaxAdviser}
                    onChange={(event) => setCostTaxAdviser(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="costAnnualAccounts" className={styles.fieldLabel}>
                    Jahresabschluss (€ p.a.)
                  </label>
                  <input
                    id="costAnnualAccounts"
                    type="number"
                    min="0"
                    step="100"
                    value={costAnnualAccounts}
                    onChange={(event) => setCostAnnualAccounts(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="costBankFees" className={styles.fieldLabel}>
                    Bankgebühren (€ p.a.)
                  </label>
                  <input
                    id="costBankFees"
                    type="number"
                    min="0"
                    step="50"
                    value={costBankFees}
                    onChange={(event) => setCostBankFees(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="costInflationPct" className={styles.fieldLabel}>
                    Kosteninflation p.a. (%)
                  </label>
                  <input
                    id="costInflationPct"
                    type="number"
                    min="0"
                    max="15"
                    step="0.1"
                    value={costInflationPct}
                    onChange={(event) => setCostInflationPct(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Summe Gründungskosten</h3>
                  <div className={styles.value}>{formatCurrency(costDetails.setupTotal)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Summe Verwaltungskosten p.a.</h3>
                  <div className={styles.value}>{formatCurrency(costDetails.annualBaseTotal)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>
                    Gesamtkosten ({result.input.projectionYears} J., inkl. Inflation)
                  </h3>
                  <div className={styles.value}>{formatCurrency(costDetails.grandTotal)}</div>
                </article>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Kostenposition</th>
                      <th>Betrag</th>
                      <th>Anteil an Gruppe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {costDetails.items.map((item) => (
                      <tr key={item.key}>
                        <td>{item.label}</td>
                        <td>{formatCurrency(item.amount)}</td>
                        <td>{formatPercent(item.shareOfGroup * 100)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })()}

        {(() => {
          const reserveAnalysis = calculateCashReserveAnalysis(result.input, {
            cashReserveMonths: Math.max(0, parseNumber(cashReserveMonths) ?? 0),
            cashReserveInterestRate: Math.max(0, parseNumber(cashReserveRatePct) ?? 0) / 100,
          });
          return (
            <section className={styles.panel}>
              <h2>Liquiditätsreserve &amp; Opportunitätskosten (Cash-Puffer)</h2>
              <p className={styles.hint}>
                Zeigt die erforderliche Liquiditätsreserve (in Monatskosten), deren versteuerte Verzinsung
                sowie die Opportunitätskosten gegenüber einer ETF-Anlage.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="cashReserveMonths" className={styles.fieldLabel}>
                    Cash-Reserve (Monate laufender Kosten)
                  </label>
                  <input
                    id="cashReserveMonths"
                    type="number"
                    min="0"
                    max="36"
                    step="1"
                    value={cashReserveMonths}
                    onChange={(event) => setCashReserveMonths(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="cashReserveRatePct" className={styles.fieldLabel}>
                    Zinssatz Liquiditätsreserve (%)
                  </label>
                  <input
                    id="cashReserveRatePct"
                    type="number"
                    min="0"
                    max="10"
                    step="0.1"
                    value={cashReserveRatePct}
                    onChange={(event) => setCashReserveRatePct(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Liquiditätsreserve</h3>
                  <div className={styles.value}>{formatCurrency(reserveAnalysis.reserveAmount)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Netto-Zins p.a. (nach KSt/SolZ)</h3>
                  <div className={styles.value}>{formatCurrency(reserveAnalysis.annualNetInterest)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Entgangener ETF-Ertrag</h3>
                  <div className={styles.value}>{formatCurrency(reserveAnalysis.lostReturnVsEtf)}</div>
                </article>
              </div>
            </section>
          );
        })()}

        {includeRealEstate && (() => {
          const vacancyDecimal = Math.min(1, Math.max(0, (parseNumber(vacancyRatePct) ?? 0) / 100));
          const vacancySim = calculateProjection({
            ...result.input,
            vacancyRate: vacancyDecimal,
          });
          const baseRentYear1 = result.input.monthlyRent * 12;
          const effectiveRentYear1 = baseRentYear1 * (1 - vacancyDecimal);
          const vacancyLast = vacancySim.rows[vacancySim.rows.length - 1] ?? null;
          const baseLast = result.rows[result.rows.length - 1] ?? null;
          const vacancyFamilyWealth =
            (vacancyLast?.foundationWealth ?? 0) + (vacancyLast?.personAssetPosition ?? 0);
          const baseFamilyWealth =
            (baseLast?.foundationWealth ?? 0) + (baseLast?.personAssetPosition ?? 0);
          return (
            <section className={styles.panel}>
              <h2>Leerstand &amp; Mietausfallwagnis</h2>
              <p className={styles.hint}>
                Berücksichtigt eine jährliche Leerstandsquote in Prozent und zeigt die Auswirkung auf
                Mieteinnahmen und Familienvermögen.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="vacancyRatePct" className={styles.fieldLabel}>
                    Leerstandsquote p.a. (%)
                  </label>
                  <input
                    id="vacancyRatePct"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={vacancyRatePct}
                    onChange={(event) => setVacancyRatePct(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Effektive Jahresmiete (Jahr 1)</h3>
                  <div className={styles.value}>{formatCurrency(effectiveRentYear1)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>
                    Familienvermögen (Jahr {result.input.projectionYears})
                  </h3>
                  <div className={styles.value}>{formatCurrency(vacancyFamilyWealth)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Vermögenseffekt durch Leerstand</h3>
                  <div className={styles.value}>
                    {formatCurrency(vacancyFamilyWealth - baseFamilyWealth)}
                  </div>
                </article>
              </div>
            </section>
          );
        })()}

        {includeRealEstate && (() => {
          const solar = calculateSolarSystemAnalysis({
            cost: Math.max(0, parseNumber(solarCost) ?? 0),
            annualYield: Math.max(0, parseNumber(solarYield) ?? 0),
            usefulLifeYears: Math.max(1, parseNumber(solarLifeYears) ?? 20),
            capacityKwp: Math.max(0, parseNumber(solarKwp) ?? 0),
          });
          return (
            <section className={styles.panel}>
              <h2>Photovoltaikanlage auf der Immobilie (§ 3 Nr. 72 EStG)</h2>
              <p className={styles.hint}>
                Erträge aus Photovoltaikanlagen bis 30 kWp sind nach § 3 Nr. 72 EStG steuerfrei.
              </p>
              {solar.warning && <p className={styles.warningText}>{solar.warning}</p>}
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="solarCost" className={styles.fieldLabel}>
                    Anschaffungskosten (€)
                  </label>
                  <input
                    id="solarCost"
                    type="number"
                    min="0"
                    step="500"
                    value={solarCost}
                    onChange={(event) => setSolarCost(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="solarYield" className={styles.fieldLabel}>
                    Jährlicher Ertrag (€)
                  </label>
                  <input
                    id="solarYield"
                    type="number"
                    min="0"
                    step="100"
                    value={solarYield}
                    onChange={(event) => setSolarYield(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="solarLifeYears" className={styles.fieldLabel}>
                    Nutzungsdauer (Jahre)
                  </label>
                  <input
                    id="solarLifeYears"
                    type="number"
                    min="1"
                    max="35"
                    step="1"
                    value={solarLifeYears}
                    onChange={(event) => setSolarLifeYears(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="solarKwp" className={styles.fieldLabel}>
                    Leistung (kWp)
                  </label>
                  <input
                    id="solarKwp"
                    type="number"
                    min="0"
                    max="200"
                    step="1"
                    value={solarKwp}
                    onChange={(event) => setSolarKwp(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Steuerstatus (§ 3 Nr. 72 EStG)</h3>
                  <div className={styles.value}>
                    {solar.isTaxFree ? "Steuerfrei (≤ 30 kWp)" : "Steuerpflichtig (> 30 kWp)"}
                  </div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Netto-Ertrag p.a.</h3>
                  <div className={styles.value}>{formatCurrency(solar.annualNetYield)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Gesamtgewinn nach Kosten</h3>
                  <div className={styles.value}>{formatCurrency(solar.totalNetProfit)}</div>
                </article>
              </div>
            </section>
          );
        })()}

        {(() => {
          const businessRelief = calculateBusinessAssetRelief({
            businessAssetValue: Math.max(0, parseNumber(businessAssetValue) ?? 0),
            reliefOption: businessReliefOption,
            giftTaxAllowance: result.input.giftTaxAllowance ?? 0,
            giftTaxClass: result.input.giftTaxClass ?? "I",
            payrollFulfilled: businessPayrollFulfilled,
            holdingPeriodFulfilled: businessHoldingFulfilled,
          });
          return (
            <section className={styles.panel}>
              <h2>Betriebsvermögen-Verschonung (§§ 13a/13b ErbStG)</h2>
              <p className={styles.hint}>
                Berechnet die 85-%-Regelverschonung (5 Jahre Behaltensfrist) bzw. 100-%-Optionsverschonung
                (7 Jahre) inkl. Nachversteuerung bei Verstoß gegen Lohnsummen- oder Behaltensfrist.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="businessAssetValue" className={styles.fieldLabel}>
                    Betriebsvermögen (€)
                  </label>
                  <input
                    id="businessAssetValue"
                    type="number"
                    min="0"
                    step="10000"
                    value={businessAssetValue}
                    onChange={(event) => setBusinessAssetValue(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="businessReliefOption" className={styles.fieldLabel}>
                    Verschonungsmodell
                  </label>
                  <select
                    id="businessReliefOption"
                    value={businessReliefOption}
                    onChange={(event) => setBusinessReliefOption(event.target.value)}
                    className={styles.fieldInput}
                  >
                    <option value="85">Regelverschonung (85 %)</option>
                    <option value="100">Optionsverschonung (100 %)</option>
                  </select>
                </div>
                <label className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={businessPayrollFulfilled}
                    onChange={(event) => setBusinessPayrollFulfilled(event.target.checked)}
                  />
                  Lohnsummenfrist eingehalten
                </label>
                <label className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={businessHoldingFulfilled}
                    onChange={(event) => setBusinessHoldingFulfilled(event.target.checked)}
                  />
                  Behaltensfrist ({businessRelief.requiredHoldingYears} J.) eingehalten
                </label>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Schenkungsteuer mit Verschonung</h3>
                  <div className={styles.value}>{formatCurrency(businessRelief.initialGiftTax)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Steuerersparnis</h3>
                  <div className={styles.value}>{formatCurrency(businessRelief.taxSavingWithRelief)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Nachversteuerung (Clawback)</h3>
                  <div className={styles.value}>{formatCurrency(businessRelief.clawbackTax)}</div>
                </article>
              </div>
            </section>
          );
        })()}

        {includeRealEstate && (() => {
          const modCost = Math.max(0, parseNumber(listedModernizationCost) ?? 0);
          const afaYears1To8 = calculateListedBuildingAfa7i({ modernizationCost: modCost, year: 1 });
          const afaYears9To12 = calculateListedBuildingAfa7i({ modernizationCost: modCost, year: 9 });
          const listedSim = calculateProjection({
            ...result.input,
            listedBuildingModernizationCost: modCost,
          });
          const listedLast = listedSim.rows[listedSim.rows.length - 1] ?? null;
          const baseLast = result.rows[result.rows.length - 1] ?? null;
          const listedWealth =
            (listedLast?.foundationWealth ?? 0) + (listedLast?.personAssetPosition ?? 0);
          const baseWealth =
            (baseLast?.foundationWealth ?? 0) + (baseLast?.personAssetPosition ?? 0);
          return (
            <section className={styles.panel}>
              <h2>Denkmal-AfA (§ 7i EStG)</h2>
              <p className={styles.hint}>
                Begünstigte Sanierungskosten bei Baudenkmälern werden 8 Jahre mit 9 % und 4 Jahre mit 7 %
                abgeschrieben (100 % über 12 Jahre).
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="listedModernizationCost" className={styles.fieldLabel}>
                    Denkmal-Sanierungskosten (€)
                  </label>
                  <input
                    id="listedModernizationCost"
                    type="number"
                    min="0"
                    step="5000"
                    value={listedModernizationCost}
                    onChange={(event) => setListedModernizationCost(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>AfA Jahre 1–8 (9 % p.a.)</h3>
                  <div className={styles.value}>{formatCurrency(afaYears1To8)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>AfA Jahre 9–12 (7 % p.a.)</h3>
                  <div className={styles.value}>{formatCurrency(afaYears9To12)}</div>
                </article>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Vermögensvorteil durch § 7i EStG</h3>
                  <div className={styles.value}>{formatCurrency(listedWealth - baseWealth)}</div>
                </article>
              </div>
            </section>
          );
        })()}

        <WealthChartPanel
          wealthChart={wealthChart}
          showRealValues={showRealValues}
          onToggleRealValues={setShowRealValues}
        />

        <TaxBreakdownPanel
          taxBreakdown={taxBreakdown}
          projectionYears={result.input.projectionYears}
          compareScenarioLabel={compareScenarioLabel}
        />

        {result.input.loanAmount > 0 && (() => {
          const minPct = Math.max(0, parseNumber(loanOptMinRate) ?? 2);
          const maxPct = Math.max(minPct, parseNumber(loanOptMaxRate) ?? 6);
          const optimization = findOptimalLoanInterestRate(result.input, {
            minRate: minPct / 100,
            maxRate: maxPct / 100,
            step: 0.001,
          });
          return (
            <section className={styles.panel}>
              <h2>Fremdvergleichs-Zinsoptimierung (Darlehen)</h2>
              <p className={styles.hint}>
                Hinweis: Dokumentieren Sie die Fremdvergleichsspanne (z. B. Bankangebote oder
                Bundesbank-Zinsstatistik), da ein Zinssatz außerhalb des Fremdvergleichs zu einer
                verdeckten Einlage oder verdeckten Gewinnausschüttung führen kann.
              </p>
              <div className={styles.grid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="loanOptMinRate" className={styles.fieldLabel}>
                    Min. Fremdvergleichszins (%)
                  </label>
                  <input
                    id="loanOptMinRate"
                    type="number"
                    min="0"
                    max="20"
                    step="0.1"
                    value={loanOptMinRate}
                    onChange={(event) => setLoanOptMinRate(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="loanOptMaxRate" className={styles.fieldLabel}>
                    Max. Fremdvergleichszins (%)
                  </label>
                  <input
                    id="loanOptMaxRate"
                    type="number"
                    min="0"
                    max="20"
                    step="0.1"
                    value={loanOptMaxRate}
                    onChange={(event) => setLoanOptMaxRate(event.target.value)}
                    className={styles.fieldInput}
                  />
                </div>
              </div>
              <div className={styles.cards}>
                <article className={styles.card}>
                  <h3 className={styles.cardTitle}>Optimaler Zinssatz</h3>
                  <div className={styles.value}>{formatPercent(optimization.bestRate * 100)}</div>
                  <div>
                    Gesamtvermögen Familie (Jahr {result.input.projectionYears}):{" "}
                    <strong>{formatCurrency(optimization.bestTotalWealth)}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleFieldChange("loanInterestRate", (optimization.bestRate * 100).toFixed(1))
                    }
                    className={styles.addStepButton}
                  >
                    Optimalen Zinssatz übernehmen
                  </button>
                </article>
              </div>
            </section>
          );
        })()}

        <section className={styles.panel}>
          <h2>Jahresübersicht</h2>
          <div className={styles.yearFilterRow}>
            <label htmlFor="overviewYear" className={styles.fieldLabel}>
              Jahr filtern
            </label>
            <select
              id="overviewYear"
              value={normalizedOverviewYear}
              onChange={(event) => handleOverviewYearChange(event.target.value)}
              className={styles.fieldInput}
            >
              <option value="all">Alle Jahre</option>
              {overviewYearOptions.map((year) => (
                <option key={year} value={year}>
                  Jahr {year}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.yearList}>
            {visibleOverviewRows.map((row) => {
              const foundationVorabTaxableBase = Math.max(
                0,
                Math.min(
                  row.foundationGrossEtfReturn,
                  row.foundationEtfVorabBase * result.input.etfBasisInterestRate * 0.7,
                ) * (1 - result.input.foundationEtfPartialExemptionRate),
              );
              // Privat: ETF-Bestand zu Jahresbeginn (vor Neuanlage) aus Zieldaten ableiten
              const personEtfVorabBase =
                row.personEtfBalance -
                row.personEtfInvestment -
                row.personGrossEtfReturn +
                row.personVorabTax;
              const personInterestAllowanceUsed = Math.min(
                row.personGuvInterest || 0,
                result.input.saverAllowance,
              );
              const personEtfSaverAllowance = result.input.saverAllowance - personInterestAllowanceUsed;
              const compareVorabTaxByType =
                compareType === "etfOnly"
                  ? row.etfOnlyVorabTax
                  : compareType === "selfUse"
                    ? row.selfUseVorabTax
                    : row.compareVorabTax;
              const compareVorabTaxLabel =
                compareType === "etfOnly"
                  ? "Privat-Vergleich (ETF-only): Vorabpauschale"
                  : compareType === "selfUse"
                    ? "Privat-Vergleich (Eigennutzung): Vorabpauschale"
                    : "Privat-Vergleich (Vermietung): Vorabpauschale";

              return (
                <div key={row.year} className={styles.yearCard}>
                <h3 className={styles.yearCardTitle}>Jahr {row.year}</h3>

                {row.additionalEndowmentGross > 0 && (
                  <p className={styles.hint}>
                    🎁 Zustiftung: {formatCurrency(row.additionalEndowmentGross)} (Schenkungsteuer{" "}
                    {formatCurrency(row.additionalEndowmentGiftTax)}, Nettozugang{" "}
                    {formatCurrency(row.additionalEndowmentNet)}).
                  </p>
                )}

                {row.propertyBoughtThisYear && (
                  <p className={styles.hint}>
                    🏠 Immobilie in diesem Jahr erworben (ETF-Teilverkauf {formatCurrency(row.etfSaleForPurchase)}, davon Steuer {formatCurrency(row.etfSaleTaxForPurchase)}, Nettomittel {formatCurrency(row.etfSaleNetForPurchase)}; Darlehen {formatCurrency(result.input.loanAmount)} aufgenommen).
                  </p>
                )}
                {row.guvMaintenanceEtfSaleGross > 0 && (
                  <p className={styles.hint}>
                    🔧 Instandhaltungsfinanzierung: ETF-Teilverkauf {formatCurrency(row.guvMaintenanceEtfSaleGross)} (Steuer {formatCurrency(row.guvMaintenanceEtfSaleTax)}, Nettomittel {formatCurrency(row.guvMaintenanceEtfSaleNet)}) zur Deckung der Instandhaltungskosten {formatCurrency(row.guvMaintenanceCashOut)}.
                  </p>
                )}
                {result.deferredPurchase && !row.propertyOwned && row.year > 0 && (
                  <p className={styles.hint}>
                    📈 ETF-Phase: Noch kein Immobilienkauf – Kapital in ETF investiert, laufende Kosten werden aus Erträgen gedeckt.
                  </p>
                )}

                <div className={styles.yearSection}>
                  <h4 className={styles.yearSectionTitle}>Übersicht</h4>
                  <div className={styles.guvColumns}>
                    <div className={styles.guvColumn}>
                      <h5 className={styles.guvColumnTitle}>Stiftung</h5>
                      <dl className={styles.dataGrid}>
                        <div className={styles.dataItem}>
                          {row.year > 0 ? (
                            <>
                              <dt>{row.propertyOwned ? "Jährl. Liquiditätsüberschuss" : "Jährl. Liquiditätsveränderung (ETF-Phase)"}</dt>
                              <dd className={row.foundationCashFlow < 0 ? styles.negative : styles.positive}>
                                {formatCurrency(row.foundationCashFlow)}
                              </dd>
                              {row.propertyOwned ? (
                                <small className={styles.formula}>{formatCurrency(row.guvRent)} (Mieteinnahmen) − {formatCurrency(row.guvAdminCost)} (Verwaltungskosten) − {formatCurrency(row.guvInterest)} (Zinsen){row.guvMaintenanceCashOut > 0 ? ` − ${formatCurrency(row.guvMaintenanceCashOut)} (Instandhaltung)` : ""}</small>
                              ) : (
                                <small className={styles.formula}>− {formatCurrency(row.guvAdminCost)} (Verwaltungskosten, keine Mieteinnahmen)</small>
                              )}
                            </>
                          ) : (
                            <>
                              <dt>Startliquidität</dt>
                              <dd>{formatCurrency(row.foundationCash)}</dd>
                              {result.deferredPurchase ? (
                                <small className={styles.formula}>{formatCurrency(result.input.initialCapital)} (Stiftungskapital) − {formatCurrency(result.giftTax)} (Schenkungssteuer){setupCostFormulaFragment} — Immobilienkauf zurückgestellt</small>
                              ) : (
                                <small className={styles.formula}>{formatCurrency(result.input.initialCapital)} (Stiftungskapital) − {formatCurrency(result.giftTax)} (Schenkungssteuer){setupCostFormulaFragment} + {formatCurrency(result.input.loanAmount)} (Darlehen) − {formatCurrency(result.propertyValue)} (Kaufpreis) − {formatCurrency(result.realEstateTax)} (GrESt)</small>
                              )}
                            </>
                          )}
                        </div>
                        <div className={styles.dataItem}>
                          <dt>Steuerliches Ergebnis</dt>
                          <dd>{formatCurrency(row.taxableResult)}</dd>
                          {row.year === 0 && (
                            <small className={styles.formula}>− {formatCurrency(result.giftTax)} (Schenkungssteuer){setupCostTaxFormulaFragment}</small>
                          )}
                          {row.year > 0 && row.propertyOwned && (
                            <small className={styles.formula}>{formatCurrency(row.guvRent)} (Mieteinnahmen) − {formatCurrency(row.guvAdminCost)} (Verwaltungskosten) − {formatCurrency(row.guvInterest)} (Zinsen) − {formatCurrency(row.guvDepreciation)} (AfA)</small>
                          )}
                          {row.year > 0 && !row.propertyOwned && (
                            <small className={styles.formula}>− {formatCurrency(row.guvAdminCost)} (Verwaltungskosten, keine Immobilienerträge)</small>
                          )}
                        </div>
                        {row.year === 0 && !result.deferredPurchase && (
                          <div className={styles.dataItem}>
                            <dt>Grunderwerbsteuer (Anschaffungskosten)</dt>
                            <dd className={styles.negative}>{formatCurrency(result.realEstateTax)}</dd>
                            <small className={styles.formula}>{formatPercent(result.input.realEstateTaxRate * 100)} × {formatCurrency(result.propertyValue)} (Kaufpreis) — Gebäudeanteil {formatCurrency(result.realEstateTaxBuildingPortion)} wird abgeschrieben</small>
                          </div>
                        )}
                        {row.propertyBoughtThisYear && (
                          <div className={styles.dataItem}>
                            <dt>Grunderwerbsteuer (Anschaffungskosten)</dt>
                            <dd className={styles.negative}>{formatCurrency(result.realEstateTax)}</dd>
                            <small className={styles.formula}>{formatPercent(result.input.realEstateTaxRate * 100)} × {formatCurrency(result.propertyValue)} (Kaufpreis) — Gebäudeanteil {formatCurrency(result.realEstateTaxBuildingPortion)} wird abgeschrieben</small>
                          </div>
                        )}
                        <div className={styles.dataItem}>
                          <dt>Nettovermögen</dt>
                          <dd>{formatCurrency(row.foundationWealth)}</dd>
                          {row.propertyOwned ? (
                            <small className={styles.formula}>{formatCurrency(row.foundationCash)} (Kassenbestand) + {formatCurrency(row.foundationEtfLiquidationValue)} (ETF nach Verkaufsteuer) + {formatCurrency(result.propertyValue)} (Immobilienwert) − {formatCurrency(row.remainingLoan)} (Restdarlehen){row.erbsRemainingLiability > 0 ? ` − ${formatCurrency(row.erbsRemainingLiability)} (Erbersatzsteuer-Verbindlichkeit)` : ""}</small>
                          ) : (
                            <small className={styles.formula}>{formatCurrency(row.foundationCash)} (Kassenbestand) + {formatCurrency(row.foundationEtfLiquidationValue)} (ETF nach Verkaufsteuer) — keine Immobilie</small>
                          )}
                        </div>
                        {row.year > 0 && row.year % ERBERSATZ_CYCLE_YEARS === 0 && (
                          <div className={styles.dataItem}>
                            <dt>Erbersatzsteuer (fällig, § 1 Abs. 1 Nr. 4 ErbStG)</dt>
                            <dd className={row.erbsTriggeredAmount > 0 ? styles.negative : undefined}>
                              {formatCurrency(row.erbsTriggeredAmount)}
                            </dd>
                            <small className={styles.formula}>
                              {ERBERSATZ_CHILDREN} × Stufentarif § 19 ErbStG StKl. {ERBERSATZ_TAX_CLASS} auf max(0, {formatCurrency((row.foundationCash + row.foundationEtfLiquidationValue + (row.propertyOwned ? result.propertyValue : 0) - row.remainingLoan) / ERBERSATZ_CHILDREN)} − {formatCurrency(ERBERSATZ_CHILD_ALLOWANCE)} Freibetrag)
                              {row.erbsTriggeredAmount > 0
                                ? ` — wird auf ${ERBERSATZ_CYCLE_YEARS} Jahresraten à ${formatCurrency(row.erbsTriggeredAmount / ERBERSATZ_CYCLE_YEARS)} verteilt`
                                : " — kein steuerpflichtiger Betrag im aktuellen 30-Jahres-Zyklus"}
                            </small>
                          </div>
                        )}
                        {row.year > 0 && (
                          <div className={styles.dataItem}>
                            <dt>Erbersatzsteuer: zahlbarer Jahresanteil</dt>
                            <dd className={row.erbsInstallmentShare > 0 ? styles.negative : undefined}>
                              {formatPercent(row.erbsInstallmentShare * 100)}
                            </dd>
                            <small className={styles.formula}>
                              {row.erbsCurrentCycleAmount > 0
                                ? `${formatCurrency(row.erbsInstallmentPaid)} von ${formatCurrency(row.erbsCurrentCycleAmount)} (aktueller Steuerfall)`
                                : "Keine laufende Erbersatzsteuer-Rate"}
                            </small>
                          </div>
                        )}
                        {row.year > 0 && row.distributionGross > 0 && (
                          <div className={styles.dataItem}>
                            <dt>Destinatärszahlungen (Ausschüttung)</dt>
                            <dd className={styles.negative}>− {formatCurrency(row.distributionGross)}</dd>
                            <small className={styles.formula}>
                              Brutto {formatCurrency(row.distributionGross)} — Steuer Destinatäre {formatCurrency(row.distributionTax)} — Netto {formatCurrency(row.distributionNet)}
                              {row.distributionEtfSaleGross > 0 ? `; ETF-Verkauf ${formatCurrency(row.distributionEtfSaleGross)} (Steuer ${formatCurrency(row.distributionEtfSaleTax)}, Netto ${formatCurrency(row.distributionEtfSaleNet)})` : ""}
                            </small>
                          </div>
                        )}
                      </dl>
                    </div>
                    <div className={styles.guvColumn}>
                      <h5 className={styles.guvColumnTitle}>Privat (Darlehensgeber)</h5>
                      <dl className={styles.dataGrid}>
                        <div className={styles.dataItem}>
                          <dt>Restdarlehen</dt>
                          <dd>{formatCurrency(row.remainingLoan)}</dd>
                          {row.year > 0 && row.propertyOwned && (
                            <small className={styles.formula}>
                              {formatCurrency(row.loanAtStartOfYear)} (Anfangsschuld) − {formatCurrency(row.scheduledRepayment)} (planm. Tilgung){row.extraRepayment > 0 ? ` − ${formatCurrency(row.extraRepayment)} (Sondertilgung)` : ""}
                            </small>
                          )}
                          {row.year > 0 && !row.propertyOwned && (
                            <small className={styles.formula}>Kein Darlehen – Immobilienkauf noch ausstehend</small>
                          )}
                        </div>
                        <div className={styles.dataItem}>
                          <dt>Netto-Zufluss</dt>
                          <dd>{formatCurrency(row.personNetCashFlow)}</dd>
                          {row.year > 0 && row.propertyOwned && (
                            <small className={styles.formula}>
                              {formatCurrency(row.scheduledRepayment)} (planm. Tilgung){row.extraRepayment > 0 ? ` + ${formatCurrency(row.extraRepayment)} (Sondertilgung)` : ""} + {formatCurrency(row.personGuvResult)} (Netto-Zinsergebnis){row.personRentPaidFromAssets > 0 ? ` − ${formatCurrency(row.personRentPaidFromAssets)} (Mietzahlung aus Vermögen)` : ""}
                            </small>
                          )}
                        </div>
                        <div className={styles.dataItem}>
                          <dt>Vermögensposition</dt>
                          <dd>{formatCurrency(row.personAssetPosition)}</dd>
                          {row.year > 0 && <small className={styles.formula}>{formatCurrency(row.remainingLoan)} (Restdarlehen) + {formatCurrency(row.personCash)} (Kasse) + {formatCurrency(row.personEtfLiquidationValue)} (ETF nach Verkaufsteuer)</small>}
                        </div>
                        {result.input.bulletLoan && bulletLoanShowReturn && row.year > 0 && (
                          <div className={styles.dataItem}>
                            <dt>Kumulierter Netto-Rückfluss (endfälliges Darlehen)</dt>
                            <dd className={styles.positive}>
                              {formatCurrency(
                                (row.remainingLoan === 0 ? result.input.loanAmount : 0) +
                                row.personCumulativeGrossInterest - row.personCumulativeInterestTax
                              )}
                            </dd>
                            <small className={styles.formula}>
                              {row.remainingLoan === 0
                                ? `${formatCurrency(result.input.loanAmount)} (Kapitalrückzahlung) + `
                                : `Kapital (${formatCurrency(result.input.loanAmount)}) noch ausstehend + `}
                              {formatCurrency(row.personCumulativeGrossInterest)} (kum. Zinsen) − {formatCurrency(row.personCumulativeInterestTax)} (kum. Steuer auf Zinsen)
                            </small>
                          </div>
                        )}
                      </dl>
                    </div>
                    <div className={styles.guvColumn}>
                      <h5 className={styles.guvColumnTitle}>Privat ohne Stiftung ({compareScenarioLabel})</h5>
                      <dl className={styles.dataGrid}>
                        <div className={styles.dataItem}>
                          <dt>Vergleichsvermögen</dt>
                          <dd>{formatCurrency(getActiveCompareWealth(row, compareType, includeRealEstate))}</dd>
                          {compareType === "etfOnly" && (
                            <small className={styles.formula}>ETF (nach Verkaufsteuer) — gleiches Startkapital ({formatCurrency(result.input.initialCapital)}), keine Immobilie, kein Darlehen, kein Verwaltungsaufwand</small>
                          )}
                          {compareType === "selfUse" && (
                            <small className={styles.formula}>Kasse + ETF (nach Verkaufsteuer) + {formatCurrency(result.propertyValue)} (Immobilienwert){result.input.selfUseKfwLoanAmount > 0 ? ` − KfW-Restschuld` : ""} — Eigennutzung, keine AfA, kein Mietvorteil{compareTaxFormulaDetail}</small>
                          )}
                          {(compareType === "rental" || !includeRealEstate) && (
                            <small className={styles.formula}>Kasse + ETF (nach Verkaufsteuer) + {formatCurrency(result.propertyValue)} (Immobilienwert) — ohne Stiftung, ohne Darlehen, ohne Verwaltungskosten, Miete zu {formatPercent(row.personalTaxRate * 100)} versteuert{compareTaxFormulaDetail}</small>
                          )}
                        </div>
                        {compareType === "rental" && row.compareMaintenanceCashOut > 0 && (
                          <div className={styles.dataItem}>
                            <dt>Instandhaltung (Privat)</dt>
                            <dd className={styles.negative}>{formatCurrency(row.compareMaintenanceCashOut)}</dd>
                            <small className={styles.formula}>
                              {row.compareMaintenanceFullDeduction > 0 && `${formatCurrency(row.compareMaintenanceFullDeduction)} voll abzugsfähig`}
                              {row.compareMaintenanceFullDeduction > 0 && row.compareMaintenanceSpreadDeduction > 0 && "; "}
                              {row.compareMaintenanceSpreadDeduction > 0 && `${formatCurrency(row.compareMaintenanceSpreadDeduction)} verteilt abgezogen (§ 82b EStDV)`}
                              {row.compareMaintenanceEtfSaleGross > 0 && `; ETF-Verkauf ${formatCurrency(row.compareMaintenanceEtfSaleGross)} (Steuer ${formatCurrency(row.compareMaintenanceEtfSaleTax)}, Netto ${formatCurrency(row.compareMaintenanceEtfSaleNet)})`}
                            </small>
                          </div>
                        )}
                        {compareType === "selfUse" && row.selfUseMaintCashOut > 0 && (
                          <div className={styles.dataItem}>
                            <dt>Instandhaltung (Eigennutzung)</dt>
                            <dd className={styles.negative}>{formatCurrency(row.selfUseMaintCashOut)}</dd>
                            <small className={styles.formula}>
                              Kein Steuerabzug (Eigennutzung)
                              {row.selfUseMaintEtfSaleGross > 0 && `; ETF-Verkauf ${formatCurrency(row.selfUseMaintEtfSaleGross)} (Steuer ${formatCurrency(row.selfUseMaintEtfSaleTax)}, Netto ${formatCurrency(row.selfUseMaintEtfSaleNet)})`}
                            </small>
                          </div>
                        )}
                        {compareType === "selfUse" && row.year > 0 && (row.selfUseKfwRepayment > 0 || row.selfUseKfwInterest > 0) && (
                          <div className={styles.dataItem}>
                            <dt>KfW-Kredit (Tilgung + Zinsen)</dt>
                            <dd className={styles.negative}>{formatCurrency(row.selfUseKfwRepayment + row.selfUseKfwInterest)}</dd>
                            <small className={styles.formula}>
                              Tilgung: {formatCurrency(row.selfUseKfwRepayment)}, Zinsen: {formatCurrency(row.selfUseKfwInterest)} ({formatPercent(result.input.selfUseKfwLoanInterestRate * 100)} auf {formatCurrency(row.selfUseRemainingKfwLoan + row.selfUseKfwRepayment)} Restschuld)
                            </small>
                          </div>
                        )}
                      </dl>
                    </div>
                  </div>
                </div>

                <div className={styles.yearSection}>
                    <h4 className={styles.yearSectionTitle}>Steuern im Jahr</h4>
                    <div className={styles.guvColumns}>
                      <div className={styles.guvColumn}>
                        <h5 className={styles.guvColumnTitle}>Stiftung</h5>
                        <dl className={styles.dataGrid}>
                          {row.year === 0 ? (
                            <>
                              <div className={styles.dataItem}>
                                <dt>Schenkungssteuer bei Gründung</dt>
                                <dd className={styles.negative}>− {formatCurrency(result.giftTax)}</dd>
                                <small className={styles.formula}>
                                  Stufentarif § 19 ErbStG auf max(0, {formatCurrency(result.input.initialCapital)} − {formatCurrency(result.input.giftTaxAllowance)} Freibetrag)
                                </small>
                              </div>
                              {!result.deferredPurchase && (
                                <div className={styles.dataItem}>
                                  <dt>Grunderwerbsteuer (Gründung)</dt>
                                  <dd className={styles.negative}>− {formatCurrency(result.realEstateTax)}</dd>
                                  <small className={styles.formula}>
                                    {formatPercent(result.input.realEstateTaxRate * 100)} × {formatCurrency(result.propertyValue)} (Kaufpreis)
                                  </small>
                                </div>
                              )}
                            </>
                          ) : (
                            <>
                              <div className={styles.dataItem}>
                                <dt>ETF-Vorabpauschale</dt>
                                <dd className={styles.negative}>− {formatCurrency(row.foundationVorabTax)}</dd>
                                <small className={styles.formula}>
                                  max(0, min({formatCurrency(row.foundationGrossEtfReturn)} Brutto-Rendite, {formatCurrency(row.foundationEtfVorabBase)} ETF-Bestand × 70 % × {formatPercent(result.input.etfBasisInterestRate * 100)} Basiszins) × (1 − {formatPercent(result.input.foundationEtfPartialExemptionRate * 100)} Teilfreistellung)) = {formatCurrency(foundationVorabTaxableBase)} steuerpflichtig; × {formatPercent(result.input.foundationEtfTaxRate * 100)} Steuersatz{row.foundationVorabTaxCredit > 0 ? `; − ${formatCurrency(row.foundationVorabTaxCredit)} Verlustvortrag` : ""}
                                </small>
                              </div>
                              <div className={styles.dataItem}>
                                <dt>Körperschaftsteuer + SolZ</dt>
                                <dd className={styles.negative}>− {formatCurrency(row.guvKstAmount)}</dd>
                                <small className={styles.formula}>
                                  {formatCurrency(row.guvKstBase)} (zu versteuerndes Einkommen) × {formatPercent(KST_COMBINED_RATE * 100)}
                                </small>
                              </div>
                              {row.erbsInstallmentPaid > 0 && (
                                <div className={styles.dataItem}>
                                  <dt>Erbersatzsteuer-Rate</dt>
                                  <dd className={styles.negative}>− {formatCurrency(row.erbsInstallmentPaid)}</dd>
                                  <small className={styles.formula}>
                                    {formatCurrency(row.erbsCurrentCycleAmount)} / {ERBERSATZ_CYCLE_YEARS} Jahre
                                  </small>
                                </div>
                              )}
                              {row.distributionTax > 0 && (
                                <div className={styles.dataItem}>
                                  <dt>Steuer Destinatäre (Ausschüttung)</dt>
                                  <dd className={styles.negative}>− {formatCurrency(row.distributionTax)}</dd>
                                  <small className={styles.formula}>
                                    max(0, {formatCurrency(row.distributionGross)} / {result.input.destinatarCount} − {formatCurrency(result.input.destinatarSaverAllowance)} Sparerpauschbetrag je Person) × {formatPercent(result.input.destinatarTaxRate * 100)} × {result.input.destinatarCount}
                                  </small>
                                </div>
                              )}
                            </>
                          )}
                        </dl>
                      </div>
                      <div className={styles.guvColumn}>
                        <h5 className={styles.guvColumnTitle}>Privatperson</h5>
                        <dl className={styles.dataGrid}>
                          {row.year === 0 ? (
                            <div className={styles.dataItem}>
                              <dt>Steuern</dt>
                              <dd>{formatCurrency(0)}</dd>
                              <small className={styles.formula}>Im Startjahr keine laufenden Privatsteuern</small>
                            </div>
                          ) : (
                            <>
                              <div className={styles.dataItem}>
                                <dt>Einkommensteuer auf Zinsen</dt>
                                <dd className={styles.negative}>− {formatCurrency(row.personGuvTax)}</dd>
                                <small className={styles.formula}>
                                  max(0, {formatCurrency(row.personGuvInterest)} − {formatCurrency(result.input.saverAllowance)}) × {formatPercent(row.personalTaxRate * 100)}
                                </small>
                              </div>
                              <div className={styles.dataItem}>
                                <dt>ETF-Vorabpauschale</dt>
                                <dd className={styles.negative}>− {formatCurrency(row.personVorabTax)}</dd>
                                <small className={styles.formula}>
                                  max(0, min({formatCurrency(row.personGrossEtfReturn)} Brutto-Rendite, {formatCurrency(personEtfVorabBase)} ETF-Bestand × 70 % × {formatPercent(result.input.etfBasisInterestRate * 100)} Basiszins) × (1 − {formatPercent(result.input.privateEtfPartialExemptionRate * 100)} Teilfreistellung){personEtfSaverAllowance > 0 ? ` − ${formatCurrency(personEtfSaverAllowance)} Sparerpauschbetrag` : ""}) × {formatPercent(result.input.privateEtfTaxRate * 100)} Steuersatz
                                </small>
                              </div>
                            </>
                          )}
                        </dl>
                      </div>
                      <div className={styles.guvColumn}>
                        <h5 className={styles.guvColumnTitle}>Privat-Vergleich</h5>
                        <dl className={styles.dataGrid}>
                          {row.year === 0 ? (
                            <div className={styles.dataItem}>
                              <dt>Steuern</dt>
                              <dd>{formatCurrency(0)}</dd>
                              <small className={styles.formula}>Im Startjahr keine laufenden Vergleichssteuern</small>
                            </div>
                          ) : (
                            <div className={styles.dataItem}>
                              <dt>{compareVorabTaxLabel}</dt>
                              <dd className={styles.negative}>− {formatCurrency(compareVorabTaxByType)}</dd>
                              <small className={styles.formula}>
                                Vorabpauschale mit {formatPercent(result.input.privateEtfPartialExemptionRate * 100)} Teilfreistellung und {formatPercent(result.input.privateEtfTaxRate * 100)} Steuersatz
                              </small>
                            </div>
                          )}
                        </dl>
                    </div>
                  </div>
                </div>

                {row.year > 0 && (
                  <div className={styles.yearSection}>
                    <h4 className={styles.yearSectionTitle}>GuV-Rechnung</h4>
                    <div className={styles.guvColumns}>
                      <div className={styles.guvColumn}>
                        <h5 className={styles.guvColumnTitle}>Stiftung</h5>
                        <dl className={styles.dataGrid}>
                          <div className={styles.dataItem}>
                            <dt>Mieteinnahmen</dt>
                            <dd>{formatCurrency(row.guvRent)}</dd>
                            {row.propertyOwned ? (
                              <small className={styles.formula}>12 Monate × {formatCurrency(result.input.monthlyRent)} (Monatsmiete)</small>
                            ) : (
                              <small className={styles.formula}>Keine Mieteinnahmen – Immobilie noch nicht erworben</small>
                            )}
                          </div>
                          <div className={styles.dataItem}>
                            <dt>Verwaltungskosten</dt>
                            <dd>{formatCurrency(row.guvAdminCost)}</dd>
                          </div>
                          <div className={styles.dataItem}>
                            <dt>Darlehenszinsen</dt>
                            <dd>{formatCurrency(row.guvInterest)}</dd>
                            {row.propertyOwned ? (
                              <small className={styles.formula}>{formatCurrency(row.loanAtStartOfYear)} (Restschuld) × {formatPercent(result.input.loanInterestRate * 100)} (Zinssatz)</small>
                            ) : (
                              <small className={styles.formula}>Kein Darlehen – Immobilienkauf noch ausstehend</small>
                            )}
                          </div>
                          <div className={styles.dataItem}>
                            <dt>AfA</dt>
                            <dd>{formatCurrency(row.guvDepreciation)}</dd>
                            {row.propertyOwned && (
                              <small className={styles.formula}>{formatCurrency(result.depreciableBuildingBase)} (Gebäude inkl. GrESt-Anteil) × {formatPercent(result.input.depreciationRate * 100)} (AfA-Satz)</small>
                            )}
                          </div>
                          {(row.guvMaintenanceCashOut > 0 || row.guvMaintenanceSpreadDeduction > 0) && (
                            <div className={styles.dataItem}>
                              <dt>Instandhaltung</dt>
                              <dd className={styles.negative}>{formatCurrency(row.guvMaintenanceCashOut)}</dd>
                              <small className={styles.formula}>
                                {row.guvMaintenanceFullDeduction > 0 && `${formatCurrency(row.guvMaintenanceFullDeduction)} voll abzugsfähig`}
                                {row.guvMaintenanceFullDeduction > 0 && row.guvMaintenanceSpreadDeduction > 0 && "; "}
                                {row.guvMaintenanceSpreadDeduction > 0 && `${formatCurrency(row.guvMaintenanceSpreadDeduction)} verteilt abgezogen (§ 82b EStDV)`}
                              </small>
                            </div>
                          )}
                          <div className={`${styles.dataItem} ${styles.dataItemResult}`}>
                            <dt>Jahresüberschuss/-fehlbetrag</dt>
                            <dd className={row.guvResult < 0 ? styles.negative : styles.positive}>
                              {formatCurrency(row.guvResult)}
                            </dd>
                            <small className={styles.formula}>{formatCurrency(row.guvRent)} (Mieteinnahmen) − {formatCurrency(row.guvAdminCost)} (Verwaltungskosten) − {formatCurrency(row.guvInterest)} (Zinsen) − {formatCurrency(row.guvDepreciation)} (AfA){row.guvMaintenanceFullDeduction > 0 ? ` − ${formatCurrency(row.guvMaintenanceFullDeduction)} (Instandhaltung Sofortabzug)` : ""}{row.guvMaintenanceSpreadDeduction > 0 ? ` − ${formatCurrency(row.guvMaintenanceSpreadDeduction)} (Instandhaltung verteilt)` : ""}</small>
                          </div>
                          {row.year > 0 && row.guvKstUsedCarryforward > 0 && (
                            <div className={styles.dataItem}>
                              <dt>Verlustvortrag (verrechnet)</dt>
                              <dd className={styles.negative}>− {formatCurrency(row.guvKstUsedCarryforward)}</dd>
                              <small className={styles.formula}>Kumulierter Verlustvortrag aus Vorjahren reduziert das zu versteuernde Einkommen</small>
                            </div>
                          )}
                          {row.year > 0 && row.guvKstAmount > 0 && (
                            <div className={styles.dataItem}>
                              <dt>Körperschaftsteuer + SolZ</dt>
                              <dd className={styles.negative}>− {formatCurrency(row.guvKstAmount)}</dd>
                              <small className={styles.formula}>{formatCurrency(row.guvKstBase)} (zu versteuerndes Einkommen) × {formatPercent(KST_COMBINED_RATE * 100)} (KSt {formatPercent(KST_RATE * 100)} + SolZ {formatPercent(SOLZ_ON_KST * 100)})</small>
                            </div>
                          )}
                          {row.year > 0 && row.guvLossCarryforward > 0 && (
                            <div className={styles.dataItem}>
                              <dt>Verlustvortrag (kumuliert)</dt>
                              <dd>{formatCurrency(row.guvLossCarryforward)}</dd>
                              <small className={styles.formula}>Noch nicht verrechnete steuerliche Verluste aus Vorjahren</small>
                            </div>
                          )}
                        </dl>
                      </div>
                      <div className={styles.guvColumn}>
                        <h5 className={styles.guvColumnTitle}>Darlehens-Person</h5>
                        <dl className={styles.dataGrid}>
                          <div className={styles.dataItem}>
                            <dt>Zinserträge</dt>
                            <dd>{formatCurrency(row.personGuvInterest)}</dd>
                            {row.propertyOwned ? (
                              <small className={styles.formula}>{formatCurrency(row.loanAtStartOfYear)} (Restschuld) × {formatPercent(result.input.loanInterestRate * 100)} (Zinssatz)</small>
                            ) : (
                              <small className={styles.formula}>Kein Darlehen ausstehend</small>
                            )}
                          </div>
                          {result.input.bulletLoan && row.year > 0 && row.propertyOwned && (row.remainingLoan > 0 || row.scheduledRepayment > 0) && (
                            <div className={styles.dataItem}>
                              <dt>Aufgestaute Zinsen (kumuliert)</dt>
                              <dd>{formatCurrency(row.personCumulativeGrossInterest)}</dd>
                              <small className={styles.formula}>Summe der Zinserträge bis Laufzeitende des endfälligen Darlehens</small>
                            </div>
                          )}
                          <div className={styles.dataItem}>
                            <dt>Einkommensteuer auf Zinsen</dt>
                            <dd>{formatCurrency(row.personGuvTax)}</dd>
                            {result.input.bulletLoan && row.year > 0 && row.propertyOwned && row.scheduledRepayment === 0 ? (
                              <small className={styles.formula}>
                                Endfälliges Darlehen: Steuer auf Zinsen ist gestundet; bisher aufgelaufen {formatCurrency(row.personCumulativeInterestTax)}, Fälligkeit in Jahr {result.input.loanTermYears}
                              </small>
                            ) : result.input.bulletLoan && row.year > 0 && row.propertyOwned && row.scheduledRepayment > 0 ? (
                              <small className={styles.formula}>
                                Endfälliges Darlehen: Einmalzahlung der kumulierten Steuer auf Zinsen bis Laufzeitende
                              </small>
                            ) : (
                              <small className={styles.formula}>max(0, {formatCurrency(row.personGuvInterest)} (Zinserträge) − {formatCurrency(result.input.saverAllowance)} (Sparerpauschbetrag)) × {formatPercent(row.personalTaxRate * 100)} (Steuersatz)</small>
                            )}
                          </div>
                          <div className={`${styles.dataItem} ${styles.dataItemResult}`}>
                            <dt>Netto-Zinsergebnis</dt>
                            <dd className={row.personGuvResult < 0 ? styles.negative : styles.positive}>
                              {formatCurrency(row.personGuvResult)}
                            </dd>
                            <small className={styles.formula}>{formatCurrency(row.personGuvInterest)} (Zinserträge) − {formatCurrency(row.personGuvTax)} (Einkommensteuer)</small>
                          </div>
                          {result.input.bulletLoan && row.scheduledRepayment > 0 && (
                            <div className={`${styles.dataItem} ${styles.dataItemResult}`}>
                              <dt>Rückzahlung Darlehen (Laufzeitende)</dt>
                              <dd className={styles.positive}>
                                {formatCurrency(row.scheduledRepayment)}
                              </dd>
                              <small className={styles.formula}>Volle Tilgung des endfälligen Darlehens in Jahr {result.input.loanTermYears}</small>
                            </div>
                          )}
                        </dl>
                      </div>
                    </div>
                  </div>
                )}

                <div className={styles.yearSection}>
                  <h4 className={styles.yearSectionTitle}>Bilanz</h4>
                  <dl className={styles.dataGrid}>
                    <div className={styles.dataItem}>
                      <dt>Immobilie (Buchwert)</dt>
                      <dd>{formatCurrency(row.buildingBookValue)}</dd>
                      {row.year > 0 && row.propertyOwned && (
                        <small className={styles.formula}>{formatCurrency(row.buildingDepreciableValue)} (Gebäude Restwert) + {formatCurrency(result.realEstateTaxLandPortion + result.input.landValue)} (Grundstück inkl. GrESt-Anteil)</small>
                      )}
                      {!row.propertyOwned && row.year > 0 && (
                        <small className={styles.formula}>Immobilie noch nicht erworben</small>
                      )}
                    </div>
                    <div className={styles.dataItem}>
                      <dt>Kassenbestand</dt>
                      <dd>{formatCurrency(row.foundationCash)}</dd>
                      {row.year === 0 ? (
                        result.deferredPurchase ? (
                          <small className={styles.formula}>{formatCurrency(result.input.initialCapital)} (Stiftungskapital) − {formatCurrency(result.giftTax)} (Schenkungssteuer){setupCostFormulaFragment} — kein Ankauf, ETF-Investition ab Jahr 1</small>
                        ) : (
                          <small className={styles.formula}>{formatCurrency(result.input.initialCapital)} (Stiftungskapital) − {formatCurrency(result.giftTax)} (Schenkungssteuer){setupCostFormulaFragment} + {formatCurrency(result.input.loanAmount)} (Darlehen) − {formatCurrency(result.propertyValue)} (Kaufpreis) − {formatCurrency(result.realEstateTax)} (GrESt)</small>
                        )
                      ) : row.propertyBoughtThisYear ? (
                        <small className={styles.formula}>{formatCurrency(row.prevFoundationCash)} (vor Kauf){row.guvMaintenanceEtfSaleNet > 0 ? ` + ${formatCurrency(row.guvMaintenanceEtfSaleNet)} (ETF-Verkauf Instandhaltungsfinanzierung)` : ""}{row.guvMaintenanceCashOut > 0 ? ` − ${formatCurrency(row.guvMaintenanceCashOut)} (Instandhaltung)` : ""} + {formatCurrency(row.etfSaleNetForPurchase)} (ETF-Erlös) + {formatCurrency(result.input.loanAmount)} (Darlehen) − {formatCurrency(result.propertyValue + result.realEstateTax)} (Kaufpreis + GrESt) + {formatCurrency(row.guvRent)} (Mieteinnahmen) − {formatCurrency(row.guvAdminCost)} (Verwaltungskosten) − {formatCurrency(row.guvInterest)} (Zinsen) − {formatCurrency(row.scheduledRepayment + row.extraRepayment)} (Tilgung){row.foundationEtfDeficitSaleNet > 0 ? ` + ${formatCurrency(row.foundationEtfDeficitSaleNet)} (ETF-Teilverkauf bei Liquiditätsbedarf)` : ""} − {formatCurrency(row.foundationEtfInvestment)} (ETF-Investition){row.erbsInstallmentPaid > 0 ? ` − ${formatCurrency(row.erbsInstallmentPaid)} (Erbersatzsteuer-Rate)` : ""}{row.distributionGross > 0 ? ` − ${formatCurrency(row.distributionGross)} (Destinatärszahlung)` : ""}</small>
                      ) : (
                        <small className={styles.formula}>{formatCurrency(row.prevFoundationCash)} (Vorjahr){row.guvMaintenanceEtfSaleNet > 0 ? ` + ${formatCurrency(row.guvMaintenanceEtfSaleNet)} (ETF-Verkauf Instandhaltungsfinanzierung)` : ""} + {formatCurrency(row.guvRent)} (Mieteinnahmen) − {formatCurrency(row.guvAdminCost)} (Verwaltungskosten) − {formatCurrency(row.guvInterest)} (Zinsen){row.guvMaintenanceCashOut > 0 ? ` − ${formatCurrency(row.guvMaintenanceCashOut)} (Instandhaltung)` : ""} [= {formatCurrency(row.foundationCashFlow)} Überschuss] − {formatCurrency(row.scheduledRepayment + row.extraRepayment)} (Tilgung{row.extraRepayment > 0 ? ` inkl. ${formatCurrency(row.extraRepayment)} Sondertilgung` : ""}){row.foundationEtfDeficitSaleNet > 0 ? ` + ${formatCurrency(row.foundationEtfDeficitSaleNet)} (ETF-Teilverkauf bei Liquiditätsbedarf)` : ""} − {formatCurrency(row.foundationEtfInvestment)} (ETF-Investition){row.erbsInstallmentPaid > 0 ? ` − ${formatCurrency(row.erbsInstallmentPaid)} (Erbersatzsteuer-Rate)` : ""}{row.distributionGross > 0 ? ` − ${formatCurrency(row.distributionGross)} (Destinatärszahlung)` : ""}</small>
                      )}
                    </div>
                    <div className={styles.dataItem}>
                      <dt>ETF-Bestand</dt>
                      <dd>{formatCurrency(row.foundationEtfBalance)}</dd>
                      {row.year > 0 && (
                        <small className={styles.formula}>
                          {row.propertyBoughtThisYear
                            ? `Nach Teilverkauf für Immobilienkauf (${formatCurrency(row.etfSaleForPurchase)} verkauft): `
                            : ""}
                          Vorjahresbestand{row.guvMaintenanceEtfSaleGross > 0
                            ? ` − ${formatCurrency(row.guvMaintenanceEtfSaleGross)} (ETF-Verkauf Instandhaltungsfinanzierung, Steuer ${formatCurrency(row.guvMaintenanceEtfSaleTax)})`
                            : ""}{row.foundationEtfDeficitSaleGross > 0
                            ? ` − ${formatCurrency(row.foundationEtfDeficitSaleGross)} (Teilverkauf bei Liquiditätsbedarf, Steuer ${formatCurrency(row.foundationEtfDeficitSaleTax)})`
                            : ""} + {formatCurrency(row.foundationEtfInvestment)} (neue ETF-Investition) + {formatCurrency(row.foundationGrossEtfReturn)} (Brutto-Rendite) − {formatCurrency(row.foundationVorabTax)} (Vorabpauschale)
                        </small>
                      )}
                    </div>
                    {row.year > 0 && (
                      <div className={styles.dataItem}>
                        <dt>ETF-Verkaufsteuer (wenn Verkauf in Jahr {row.year})</dt>
                        <dd className={styles.negative}>{formatCurrency(row.foundationEtfSaleTax)}</dd>
                        <small className={styles.formula}>max(0, ({formatCurrency(row.foundationEtfBalance)} − Einzahlungen) × (1 − {formatPercent(result.input.foundationEtfPartialExemptionRate * 100)}) − bereits vorab besteuerte Gewinne) × {formatPercent(result.input.foundationEtfTaxRate * 100)} = Steuer auf {formatCurrency(row.foundationEtfTaxableSaleGain)}</small>
                      </div>
                    )}
                    <div className={styles.dataItem}>
                      <dt>Bilanzsumme</dt>
                      <dd>{formatCurrency(row.totalAssets)}</dd>
                      <small className={styles.formula}>{formatCurrency(row.foundationCash)} (Kassenbestand) + {formatCurrency(row.foundationEtfLiquidationValue)} (ETF nach Verkaufsteuer) + {formatCurrency(row.buildingBookValue)} (Immobilie)</small>
                    </div>
                    <div className={styles.dataItem}>
                      <dt>Darlehen</dt>
                      <dd>{formatCurrency(row.remainingLoan)}</dd>
                    </div>
                    {row.erbsRemainingLiability > 0 && (
                      <div className={styles.dataItem}>
                        <dt>Erbersatzsteuer-Verbindlichkeit</dt>
                        <dd className={styles.negative}>{formatCurrency(row.erbsRemainingLiability)}</dd>
                        <small className={styles.formula}>Verbleibende Steuerschuld gegenüber dem Finanzamt (§ 24 ErbStG)</small>
                      </div>
                    )}
                    <div className={styles.dataItem}>
                      <dt>Eigenkapital</dt>
                      <dd className={row.equity < 0 ? styles.negative : styles.positive}>
                        {formatCurrency(row.equity)}
                      </dd>
                      <small className={styles.formula}>{formatCurrency(row.totalAssets)} (Bilanzsumme) − {formatCurrency(row.remainingLoan)} (Darlehen){row.erbsRemainingLiability > 0 ? ` − ${formatCurrency(row.erbsRemainingLiability)} (Erbersatzsteuer)` : ""}</small>
                    </div>
                  </dl>
                </div>
              </div>
            )})}
          </div>
          <p className={styles.note}>
            Das Nettovermögen der Stiftung nutzt den Immobilienwert aus Gebäude +
            Grundstück. Die AfA wirkt nur auf das steuerliche Ergebnis. Die
            Vermögensposition der Person setzt sich aus Restforderung und bereits
            zugeflossenen, nach Steuern verbleibenden Zahlungen zusammen. Positive
            Liquidität wird jährlich in ETF-Anteile umgeschichtet (Rendite:
            {" "}
            {formatPercent(result.input.etfReturnRate * 100)}). Die Vorabpauschale
            wird jährlich auf den niedrigeren Wert aus Brutto-ETF-Rendite und
            Basisertrag (ETF-Wert × 70 % × Basiszins{" "}
            {formatPercent(result.input.etfBasisInterestRate * 100)}) angesetzt
            und mit getrennten Sätzen besteuert
            (Stiftung: {formatPercent(result.input.foundationEtfTaxRate * 100)},
            Privat/Vergleich: {formatPercent(result.input.privateEtfTaxRate * 100)}).
            Für die ETF-Steuerbasis gilt eine Teilfreistellung (Stiftung:
            {" "}
            {formatPercent(result.input.foundationEtfPartialExemptionRate * 100)},
            Privat/Vergleich:
            {" "}
            {formatPercent(result.input.privateEtfPartialExemptionRate * 100)});
            zusätzlich wird eine hypothetische Verkaufsteuer auf noch nicht über
            Vorabpauschale besteuerte ETF-Gewinne berücksichtigt. Der
            Sparerpauschbetrag ({formatCurrency(result.input.saverAllowance)}/Jahr)
            reduziert die steuerpflichtigen Zinserträge des Darlehensgebers; ein
            verbleibender Restbetrag mindert die jährliche Vorabpauschale des
            Privat-ETF. Für das Vergleichsszenario wird der Sparerpauschbetrag
            vollständig auf die ETF-Vorabpauschale angerechnet. Die
            Erbersatzsteuer (§ 1 Abs. 1 Nr. 4 ErbStG) wird alle 30 Jahre auf
            Grundlage des Nettovermögens (2 fiktive Kinder, Freibetrag je{" "}
            {formatCurrency(ERBERSATZ_CHILD_ALLOWANCE)}, progressiver Stufentarif
            Steuerklasse {ERBERSATZ_TAX_CLASS} gem. § 19 ErbStG) berechnet und in 30 gleichen
            Jahresraten (§ 24 ErbStG) beglichen; die Verbindlichkeit wird bis zur
            vollständigen Tilgung als Fremdkapital ausgewiesen.
            {result.input.annualDistribution > 0 && (
              <>
                {" "}Destinatärszahlungen (§ 20 Abs. 1 Nr. 9 EStG): jährlich{" "}
                {formatCurrency(result.input.annualDistribution)} Brutto-Ausschüttung an{" "}
                {result.input.destinatarCount} Begünstigte; Steuersatz{" "}
                {formatPercent(result.input.destinatarTaxRate * 100)}, Sparerpauschbetrag je{" "}
                {formatCurrency(result.input.destinatarSaverAllowance)}. Die Ausschüttung
                mindert die Stiftungsliquidität nach KSt; bei Bedarf erfolgt ein anteiliger
                ETF-Verkauf zur Finanzierung.
              </>
            )}
          </p>
        </section>
      </main>
      <StickyFooter
        breakEven={wealthChart.breakEven}
        projectionYears={result.input.projectionYears}
        wealthDiff={wealthDiff}
      />
    </>
  );
}
