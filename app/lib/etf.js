import { ETF_VORABPAUSCHALE_BASIS_FACTOR } from "./constants";

export function computeEtfSaleTaxData(
  balanceAfterTax,
  contributionsAfterInvestment,
  taxedGainsAfterYear,
  taxRate,
  partialExemptionRate,
) {
  const taxableRatio = Math.max(0, 1 - partialExemptionRate);
  const taxableSaleGain = Math.max(
    0,
    (balanceAfterTax - contributionsAfterInvestment) * taxableRatio - taxedGainsAfterYear,
  );
  const saleTax = taxableSaleGain * taxRate;
  const etfLiquidationValue = balanceAfterTax - saleTax;

  return { taxableSaleGain, saleTax, etfLiquidationValue };
}

export function computePartialEtfSale(
  neededNetProceeds,
  etfBalance,
  etfContributions,
  etfTaxedGains,
  taxRate,
  partialExemptionRate,
) {
  if (etfBalance <= 0 || neededNetProceeds <= 0) {
    return { fraction: 0, grossSale: 0, saleTax: 0, netProceeds: 0 };
  }

  const taxableRatio = Math.max(0, 1 - partialExemptionRate);
  const taxableGainBase = Math.max(
    0,
    (etfBalance - etfContributions) * taxableRatio - etfTaxedGains,
  );
  const fullLiquidationValue = etfBalance - taxableGainBase * taxRate;

  if (fullLiquidationValue <= 0) {
    return { fraction: 1, grossSale: etfBalance, saleTax: 0, netProceeds: 0 };
  }

  const fraction = Math.min(1, neededNetProceeds / fullLiquidationValue);
  const grossSale = fraction * etfBalance;
  const saleTax = fraction * taxableGainBase * taxRate;
  const netProceeds = grossSale - saleTax;

  return { fraction, grossSale, saleTax, netProceeds };
}

export function applyEtfYear({
  cash,
  etfBalance,
  etfContributions,
  etfTaxedGains,
  returnRate,
  costRatio = 0,
  basisInterestRate = 0,
  taxRate,
  partialExemptionRate,
  saverAllowance = 0,
}) {
  const taxableRatio = Math.max(0, 1 - partialExemptionRate);
  const netReturnRate = Math.max(0, returnRate - costRatio);
  let currentCash = cash;
  let currentEtfBalance = etfBalance;
  let currentEtfContributions = etfContributions;
  let currentEtfTaxedGains = etfTaxedGains;
  let etfDeficitSaleGross = 0;
  let etfDeficitSaleTax = 0;
  let etfDeficitSaleNet = 0;

  if (currentCash < 0 && currentEtfBalance > 0) {
    const deficitSale = computePartialEtfSale(
      -currentCash,
      currentEtfBalance,
      currentEtfContributions,
      currentEtfTaxedGains,
      taxRate,
      partialExemptionRate,
    );
    etfDeficitSaleGross = deficitSale.grossSale;
    etfDeficitSaleTax = deficitSale.saleTax;
    etfDeficitSaleNet = deficitSale.netProceeds;
    currentCash += etfDeficitSaleNet;
    currentEtfBalance -= etfDeficitSaleGross;
    currentEtfContributions *= 1 - deficitSale.fraction;
    currentEtfTaxedGains *= 1 - deficitSale.fraction;
  }

  const etfCashInvestment = Math.max(0, currentCash);
  const cashAfterInvestment = currentCash - etfCashInvestment;
  const etfBalanceAfterInvestment = currentEtfBalance + etfCashInvestment;
  const etfContributionsAfterInvestment = currentEtfContributions + etfCashInvestment;
  const grossEtfReturn = etfBalanceAfterInvestment * netReturnRate;
  // Per § 18 Abs. 1 InvStG the Vorabpauschale basis is the ETF value at the start of the year
  // (i.e. the balance BEFORE any new cash investment in the current year).
  const baseYieldForVorab = etfBalance * basisInterestRate * ETF_VORABPAUSCHALE_BASIS_FACTOR;
  const vorabGainBeforePartialExemption = Math.max(0, Math.min(grossEtfReturn, baseYieldForVorab));
  const taxableVorabGainBeforeAllowance = vorabGainBeforePartialExemption * taxableRatio;
  const taxableVorabGain = Math.max(0, taxableVorabGainBeforeAllowance - saverAllowance);
  const vorabTax = taxableVorabGain * taxRate;
  const etfBalanceAfterTax = etfBalanceAfterInvestment + grossEtfReturn - vorabTax;
  const etfTaxedGainsAfterYear = currentEtfTaxedGains + taxableVorabGain;
  const { taxableSaleGain, saleTax, etfLiquidationValue } = computeEtfSaleTaxData(
    etfBalanceAfterTax,
    etfContributionsAfterInvestment,
    etfTaxedGainsAfterYear,
    taxRate,
    partialExemptionRate,
  );

  return {
    cashAfterInvestment,
    etfBalanceAfterTax,
    etfContributionsAfterInvestment,
    etfTaxedGainsAfterYear,
    etfInvestment: etfCashInvestment,
    etfDeficitSaleGross,
    etfDeficitSaleTax,
    etfDeficitSaleNet,
    grossEtfReturn,
    vorabTax,
    vorabTaxableGain: taxableVorabGain,
    taxableSaleGain,
    saleTax,
    etfLiquidationValue,
  };
}
