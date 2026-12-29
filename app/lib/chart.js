import { CHART_COORDINATE_PRECISION } from "./constants";

const currency = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const percent = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatCurrency(value) {
  return currency.format(value);
}

export function formatPercent(value) {
  return `${percent.format(value)} %`;
}

export function formatDecimalAsPercent(rate) {
  return formatPercent(rate * 100);
}

export function createSvgLinePath(points) {
  if (points.length === 0) {
    return "";
  }

  return points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"} ${point.x.toFixed(CHART_COORDINATE_PRECISION)} ${point.y.toFixed(CHART_COORDINATE_PRECISION)}`,
    )
    .join(" ");
}

export function adjustForInflation(value, year, inflationRate) {
  if (!inflationRate || year <= 0) {
    return value;
  }
  return value / Math.pow(1 + inflationRate, year);
}
