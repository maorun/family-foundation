"use client";

import { useState } from "react";
import styles from "../page.module.css";
import { createSvgLinePath, formatCurrency } from "../lib/projection";

export default function WealthChartPanel({
  wealthChart,
  showRealValues = false,
  onToggleRealValues,
}) {
  const [focusedPoint, setFocusedPoint] = useState(null);
  const seriesSummary = wealthChart.lines
    .map((line) => {
      const last = line.values[line.values.length - 1];
      return last ? `${line.label}: ${formatCurrency(last.value)} in Jahr ${last.year}` : line.label;
    })
    .join("; ");

  return (
    <section className={styles.panel}>
      <h2>Vermögensverlauf</h2>
      <p className={styles.hint}>
        Das Diagramm aktualisiert sich direkt bei jeder Parameteränderung.
      </p>
      {onToggleRealValues && (
        <div className={styles.checkboxRow}>
          <input
            id="showRealValues"
            type="checkbox"
            checked={showRealValues}
            onChange={(event) => onToggleRealValues(event.target.checked)}
            className={styles.checkbox}
          />
          <label htmlFor="showRealValues" className={styles.checkboxLabel}>
            Reale Kaufkraft (inflationsbereinigt) anzeigen
          </label>
        </div>
      )}
      <div className={styles.chartWrap}>
        <svg
          viewBox={`0 0 ${wealthChart.chartWidth} ${wealthChart.chartHeight}`}
          className={styles.chart}
          role="img"
          aria-labelledby="wealth-chart-title wealth-chart-desc"
        >
          <title id="wealth-chart-title">
            Zeitlicher Verlauf von Stiftungs-, Privat- und Gesamtvermögen
          </title>
          <desc id="wealth-chart-desc">
            {`Liniendiagramm über den Projektionszeitraum (${showRealValues ? "reale Kaufkraft" : "nominale Werte"}). ${seriesSummary}.`}
          </desc>

          {wealthChart.yTicks.map((tick) => (
            <g key={`y-${tick.y}`}>
              <line
                x1={wealthChart.margin.left}
                y1={tick.y}
                x2={wealthChart.chartWidth - wealthChart.margin.right}
                y2={tick.y}
                className={styles.chartGridLine}
              />
              <text x={wealthChart.margin.left - 6} y={tick.y + 4} className={styles.chartAxisLabel}>
                {formatCurrency(tick.value)}
              </text>
            </g>
          ))}

          {wealthChart.xTicks.map((tick) => (
            <g key={`x-${tick.year}`}>
              <line
                x1={tick.x}
                y1={wealthChart.margin.top}
                x2={tick.x}
                y2={wealthChart.chartHeight - wealthChart.margin.bottom}
                className={styles.chartGridLineVertical}
              />
              <text
                x={tick.x}
                y={wealthChart.chartHeight - wealthChart.xAxisLabelOffset}
                className={styles.chartAxisLabelX}
              >
                {tick.year}
              </text>
            </g>
          ))}

          {wealthChart.lines.map((line) => (
            <g key={line.id}>
              <path
                d={createSvgLinePath(line.points)}
                fill="none"
                stroke={line.color}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {line.points.map((point) => (
                <circle
                  key={`${line.id}-${point.year}`}
                  cx={point.x}
                  cy={point.y}
                  r={focusedPoint?.id === `${line.id}-${point.year}` ? 6 : 3.5}
                  fill={line.color}
                  className={styles.chartPoint}
                  tabIndex={0}
                  aria-label={`${line.label}, Jahr ${point.year}: ${formatCurrency(point.value)}`}
                  onFocus={() =>
                    setFocusedPoint({
                      id: `${line.id}-${point.year}`,
                      label: line.label,
                      year: point.year,
                      value: point.value,
                    })
                  }
                  onBlur={() => setFocusedPoint(null)}
                />
              ))}
            </g>
          ))}

          {wealthChart.breakEven && (
            <g>
              <line
                x1={wealthChart.breakEven.x}
                y1={wealthChart.margin.top}
                x2={wealthChart.breakEven.x}
                y2={wealthChart.chartHeight - wealthChart.margin.bottom}
                className={styles.chartBreakEvenLine}
              />
              <text
                x={wealthChart.breakEven.x + 5}
                y={wealthChart.margin.top + 14}
                className={styles.chartBreakEvenLabel}
              >
                Break-Even: Jahr {wealthChart.breakEven.year}
              </text>
            </g>
          )}
        </svg>
      </div>
      {focusedPoint && (
        <p className={styles.hint} role="status" aria-live="polite">
          Ausgewählter Datenpunkt: {focusedPoint.label}, Jahr {focusedPoint.year} –{" "}
          {formatCurrency(focusedPoint.value)}
        </p>
      )}
      <div className={styles.chartLegend}>
        {wealthChart.lines.map((line) => (
          <div key={`legend-${line.id}`} className={styles.chartLegendItem}>
            <span
              className={styles.chartLegendSwatch}
              style={{ backgroundColor: line.color }}
              aria-hidden="true"
            />
            <span>{line.label}</span>
          </div>
        ))}
      </div>
      {wealthChart.breakEven ? (
        <p className={styles.breakEvenBadge}>
          ✓ Break-Even erreicht in Jahr {wealthChart.breakEven.year} – ab diesem Jahr erreicht oder
          übersteigt das Gesamtvermögen (Stiftung) das Vergleichsvermögen (Privatvermietung).
        </p>
      ) : (
        <p className={styles.breakEvenMissing}>Kein Break-Even im Projektionszeitraum erreicht.</p>
      )}
    </section>
  );
}
