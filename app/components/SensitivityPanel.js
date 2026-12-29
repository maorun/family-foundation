import styles from "../page.module.css";
import { formatCurrency, formatPercent } from "../lib/projection";

function formatSignedCurrency(value) {
  if (value > 0) return `+${formatCurrency(value)}`;
  if (value < 0) return `−${formatCurrency(Math.abs(value))}`;
  return formatCurrency(0);
}

export default function SensitivityPanel({
  projectionYears,
  sensitivityScenarios,
  sensitivityMatrix,
}) {
  return (
    <section className={styles.panel}>
      <h2>Sensitivitätsanalyse</h2>
      <p className={styles.hint}>
        Ergebnis = Vermögensvorteil (Stiftung + Person) gegenüber dem Vergleich im Jahr{" "}
        {projectionYears}.
      </p>
      <div className={styles.cards}>
        {sensitivityScenarios.map((scenario) => (
          <article key={scenario.id} className={styles.card}>
            <h3 className={styles.cardTitle}>{scenario.title}</h3>
            <div className={styles.value}>{formatCurrency(scenario.outcomeDelta)}</div>
            <div>
              Veränderung gegenüber Basis:{" "}
              <strong
                className={
                  scenario.impact === 0
                    ? styles.neutral
                    : scenario.impact < 0
                      ? styles.negative
                      : styles.positive
                }
              >
                {formatSignedCurrency(scenario.impact)}
              </strong>
            </div>
          </article>
        ))}
      </div>

      {sensitivityMatrix && (
        <div className={styles.taxStepsSection}>
          <h3 className={styles.cardTitle}>
            2D-Sensitivitätsmatrix: ETF-Rendite vs. Darlehenszins (Jahr {projectionYears})
          </h3>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead className={styles.tableHead}>
                <tr>
                  <th>ETF-Rendite \ Darlehenszins</th>
                  {sensitivityMatrix.loanRates.map((loanRate, idx) => (
                    <th key={`loan-${idx}`}>{formatPercent(loanRate * 100)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sensitivityMatrix.cells.map((rowCells, rIdx) => (
                  <tr key={`etf-${rIdx}`}>
                    <td data-label="ETF-Rendite">
                      <strong>{formatPercent(sensitivityMatrix.etfRates[rIdx] * 100)}</strong>
                    </td>
                    {rowCells.map((cell, cIdx) => (
                      <td
                        key={`cell-${rIdx}-${cIdx}`}
                        data-label={formatPercent(cell.loanRate * 100)}
                        className={
                          cell.outcomeDelta === 0
                            ? styles.neutral
                            : cell.outcomeDelta > 0
                              ? styles.positive
                              : styles.negative
                        }
                      >
                        {cell.isBase ? (
                          <strong>{formatSignedCurrency(cell.outcomeDelta)}</strong>
                        ) : (
                          formatSignedCurrency(cell.outcomeDelta)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
