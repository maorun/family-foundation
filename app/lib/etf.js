import { ETF_VORABPAUSCHALE_BASIS_FACTOR } from "./constants";

export function computeEtfSaleTaxData(
  balanceAfterTax,
  contributionsAfterInvestment,
  taxedGainsAfterYear,
  taxRate,
  partialExemptionRate,
  lossCarryforward = 0,
) {
  const taxableRatio = Math.max(0, 1 - partialExemptionRate);
  const rawTaxableSaleGain = Math.max(
    0,
    (balanceAfterTax - contributionsAfterInvestment) * taxableRatio - taxedGainsAfterYear,
  );
  const taxableSaleGain = Math.max(0, rawTaxableSaleGain - Math.max(0, lossCarryforward));
  const saleTax = taxableSaleGain * taxRate;
  const etfLiquidationValue = balanceAfterTax - saleTax;

  return { taxableSaleGain, saleTax, etfLiquidationValue };
}

export function computePartialEtfSaleWithLoss(
  neededNetProceeds,
  etfBalance,
  etfContributions,
  etfTaxedGains,
  taxRate,
  partialExemptionRate,
  lossCarryforward = 0,
) {
  if (etfBalance <= 0 || neededNetProceeds <= 0) {
    return {
      fraction: 0,
      grossSale: 0,
      saleTax: 0,
      netProceeds: 0,
      realizedLoss: 0,
      usedLossCarryforward: 0,
    };
  }

  const taxableRatio = Math.max(0, 1 - partialExemptionRate);
  const taxableGainBase = Math.max(
    0,
    (etfBalance - etfContributions) * taxableRatio - etfTaxedGains,
  );
  const effectiveTaxableGainBase = Math.max(0, taxableGainBase - Math.max(0, lossCarryforward));
  const fullLiquidationValue = etfBalance - effectiveTaxableGainBase * taxRate;

  if (fullLiquidationValue <= 0) {
    return {
      fraction: 1,
      grossSale: etfBalance,
      saleTax: 0,
      netProceeds: 0,
      realizedLoss: Math.max(0, (etfContributions - etfBalance) * taxableRatio),
      usedLossCarryforward: 0,
    };
  }

  const fraction = Math.min(1, neededNetProceeds / fullLiquidationValue);
  const grossSale = fraction * etfBalance;
  const fractionalGain = fraction * taxableGainBase;
  const usedLossCarryforward = Math.min(Math.max(0, lossCarryforward), fractionalGain);
  const saleTax = (fractionalGain - usedLossCarryforward) * taxRate;
  const netProceeds = grossSale - saleTax;
  const realizedLoss = fraction * Math.max(0, (etfContributions - etfBalance) * taxableRatio);

  return {
    fraction,
    grossSale,
    saleTax,
    netProceeds,
    realizedLoss,
    usedLossCarryforward,
  };
}

export function computePartialEtfSale(
  neededNetProceeds,
  etfBalance,
  etfContributions,
  etfTaxedGains,
  taxRate,
  partialExemptionRate,
  lossCarryforward = 0,
) {
  const { fraction, grossSale, saleTax, netProceeds } = computePartialEtfSaleWithLoss(
    neededNetProceeds,
    etfBalance,
    etfContributions,
    etfTaxedGains,
    taxRate,
    partialExemptionRate,
    lossCarryforward,
  );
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
  lossCarryforward = 0,
  distributionYield = 0,
}) {
  const taxableRatio = Math.max(0, 1 - partialExemptionRate);
  const netReturnRate = Math.max(0, returnRate - costRatio);
  const safeDistributionYield = Math.max(0, distributionYield);
  let currentCash = cash;
  let currentEtfBalance = etfBalance;
  let currentEtfContributions = etfContributions;
  let currentEtfTaxedGains = etfTaxedGains;
  let currentLossCarryforward = Math.max(0, lossCarryforward);
  let etfDeficitSaleGross = 0;
  let etfDeficitSaleTax = 0;
  let etfDeficitSaleNet = 0;

  if (currentCash < 0 && currentEtfBalance > 0) {
    const deficitSale = computePartialEtfSaleWithLoss(
      -currentCash,
      currentEtfBalance,
      currentEtfContributions,
      currentEtfTaxedGains,
      taxRate,
      partialExemptionRate,
      currentLossCarryforward,
    );
    etfDeficitSaleGross = deficitSale.grossSale;
    etfDeficitSaleTax = deficitSale.saleTax;
    etfDeficitSaleNet = deficitSale.netProceeds;
    currentCash += etfDeficitSaleNet;
    currentEtfBalance -= etfDeficitSaleGross;
    currentEtfContributions *= 1 - deficitSale.fraction;
    currentEtfTaxedGains *= 1 - deficitSale.fraction;
    currentLossCarryforward =
      currentLossCarryforward - deficitSale.usedLossCarryforward + deficitSale.realizedLoss;
  }

  const etfCashInvestment = Math.max(0, currentCash);
  const cashAfterInvestment = currentCash - etfCashInvestment;
  const etfBalanceAfterInvestment = currentEtfBalance + etfCashInvestment;
  let etfContributionsAfterInvestment = currentEtfContributions + etfCashInvestment;
  const etfCostPaid = etfBalanceAfterInvestment * Math.max(0, costRatio);
  const grossEtfReturn = etfBalanceAfterInvestment * netReturnRate;

  // Ausschüttungen (§ 20 InvStG): mit Teilfreistellung besteuern, Nettobetrag wiederanlegen
  const grossDistribution = etfBalanceAfterInvestment * safeDistributionYield;
  const taxableDistBeforeAllowance = grossDistribution * taxableRatio;
  const distLossUsed = Math.min(currentLossCarryforward, taxableDistBeforeAllowance);
  currentLossCarryforward -= distLossUsed;
  const distAfterLoss = taxableDistBeforeAllowance - distLossUsed;
  const distAllowanceUsed = Math.min(saverAllowance, distAfterLoss);
  const remainingSaverAllowance = Math.max(0, saverAllowance - distAllowanceUsed);
  const taxableDistribution = Math.max(0, distAfterLoss - distAllowanceUsed);
  const etfDistributionTax = taxableDistribution * taxRate;
  const netDistribution = grossDistribution - etfDistributionTax;
  etfContributionsAfterInvestment += netDistribution;

  // Per § 18 Abs. 1 InvStG the Vorabpauschale basis is the ETF value at the start of the year
  // (i.e. the balance BEFORE any new cash investment in the current year), reduced by distributions.
  const baseYieldForVorab = etfBalance * basisInterestRate * ETF_VORABPAUSCHALE_BASIS_FACTOR;
  const vorabGainBeforePartialExemption = Math.max(
    0,
    Math.min(grossEtfReturn, baseYieldForVorab) - grossDistribution,
  );
  const taxableVorabGainBeforeAllowance = vorabGainBeforePartialExemption * taxableRatio;
  const vorabLossUsed = Math.min(currentLossCarryforward, taxableVorabGainBeforeAllowance);
  currentLossCarryforward -= vorabLossUsed;
  const taxableVorabGain = Math.max(
    0,
    taxableVorabGainBeforeAllowance - vorabLossUsed - remainingSaverAllowance,
  );
  const vorabTax = taxableVorabGain * taxRate;
  const etfBalanceAfterTax =
    etfBalanceAfterInvestment + grossEtfReturn - etfDistributionTax - vorabTax;
  const etfTaxedGainsAfterYear = currentEtfTaxedGains + taxableVorabGain;
  const { taxableSaleGain, saleTax, etfLiquidationValue } = computeEtfSaleTaxData(
    etfBalanceAfterTax,
    etfContributionsAfterInvestment,
    etfTaxedGainsAfterYear,
    taxRate,
    partialExemptionRate,
    currentLossCarryforward,
  );

  return {
    cashAfterInvestment,
    etfBalanceAfterTax,
    etfContributionsAfterInvestment,
    etfTaxedGainsAfterYear,
    etfLossCarryforwardAfterYear: currentLossCarryforward,
    etfInvestment: etfCashInvestment,
    etfDeficitSaleGross,
    etfDeficitSaleTax,
    etfDeficitSaleNet,
    etfCostPaid,
    grossEtfReturn,
    grossDistribution,
    etfDistributionTax,
    vorabTax,
    vorabTaxableGain: taxableVorabGain,
    taxableSaleGain,
    saleTax,
    etfLiquidationValue,
  };
}
