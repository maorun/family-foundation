import styles from "../page.module.css";
import { formatCurrency } from "../lib/projection";
import { compareScenarioMetrics } from "../lib/scenarios";

function formatSignedCurrency(value) {
  if (value > 0) return `+${formatCurrency(value)}`;
  if (value < 0) return `−${formatCurrency(Math.abs(value))}`;
  return formatCurrency(0);
}

export default function ScenarioComparisonPanel({
  scenarios,
  compareScenarioName,
  onCompareScenarioChange,
  activeScenarioName,
  activeMetrics,
  compareMetrics,
}) {
  if (!scenarios || scenarios.length === 0) {
    return null;
  }

  const delta = compareMetrics ? compareScenarioMetrics(activeMetrics, compareMetrics) : null;
  const activeLabel = activeScenarioName || "Aktuelle Konfiguration";

  return (
    <section className={styles.panel}>
      <h2>Szenario-Vergleich</h2>
      <p className={styles.hint}>
        Wählen Sie ein gespeichertes Szenario, um Endvermögen und Steuerkennzahlen direkt neben der
        aktuellen Konfiguration zu vergleichen.
      </p>
      <div className={styles.yearFilterRow}>
        <label htmlFor="compareScenarioSelect" className={styles.fieldLabel}>
          Vergleichsszenario
        </label>
        <select
          id="compareScenarioSelect"
          value={compareScenarioName}
          onChange={(event) => onCompareScenarioChange(event.target.value)}
          className={styles.fieldInput}
        >
          <option value="">Kein Vergleichsszenario gewählt</option>
          {scenarios.map((scenario) => (
            <option key={scenario.name} value={scenario.name}>
              {scenario.name}
            </option>
          ))}
        </select>
      </div>

      {compareMetrics && delta && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead className={styles.tableHead}>
              <tr>
                <th>Kennzahl</th>
                <th>{activeLabel}</th>
                <th>{compareScenarioName}</th>
                <th>Differenz (Aktuell − Vergleich)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td data-label="Kennzahl">Gesamtvermögen (Jahr {activeMetrics.projectionYears})</td>
                <td data-label={activeLabel}>{formatCurrency(activeMetrics.combinedWealth)}</td>
                <td data-label={compareScenarioName}>
                  {formatCurrency(compareMetrics.combinedWealth)}
                </td>
                <td
                  data-label="Differenz"
                  className={
                    delta.combinedWealthDelta === 0
                      ? styles.neutral
                      : delta.combinedWealthDelta > 0
                        ? styles.positive
                        : styles.negative
                  }
                >
                  {formatSignedCurrency(delta.combinedWealthDelta)}
                </td>
              </tr>
              <tr>
                <td data-label="Kennzahl">Stiftungsvermögen</td>
                <td data-label={activeLabel}>{formatCurrency(activeMetrics.foundationWealth)}</td>
                <td data-label={compareScenarioName}>
                  {formatCurrency(compareMetrics.foundationWealth)}
                </td>
                <td
                  data-label="Differenz"
                  className={
                    delta.foundationWealthDelta === 0
                      ? styles.neutral
                      : delta.foundationWealthDelta > 0
                        ? styles.positive
                        : styles.negative
                  }
                >
                  {formatSignedCurrency(delta.foundationWealthDelta)}
                </td>
              </tr>
              <tr>
                <td data-label="Kennzahl">Privatvermögen (Darlehensgeber)</td>
                <td data-label={activeLabel}>
                  {formatCurrency(activeMetrics.personAssetPosition)}
                </td>
                <td data-label={compareScenarioName}>
                  {formatCurrency(compareMetrics.personAssetPosition)}
                </td>
                <td
                  data-label="Differenz"
                  className={
                    delta.personAssetPositionDelta === 0
                      ? styles.neutral
                      : delta.personAssetPositionDelta > 0
                        ? styles.positive
                        : styles.negative
                  }
                >
                  {formatSignedCurrency(delta.personAssetPositionDelta)}
                </td>
              </tr>
              <tr>
                <td data-label="Kennzahl">Schenkungsteuer bei Gründung</td>
                <td data-label={activeLabel}>{formatCurrency(activeMetrics.giftTax)}</td>
                <td data-label={compareScenarioName}>{formatCurrency(compareMetrics.giftTax)}</td>
                <td
                  data-label="Differenz"
                  className={
                    delta.giftTaxDelta === 0
                      ? styles.neutral
                      : delta.giftTaxDelta < 0
                        ? styles.positive
                        : styles.negative
                  }
                >
                  {formatSignedCurrency(delta.giftTaxDelta)}
                </td>
              </tr>
              <tr>
                <td data-label="Kennzahl">Vermögensvorteil ggü. Vergleich</td>
                <td data-label={activeLabel}>{formatCurrency(activeMetrics.outcomeDelta)}</td>
                <td data-label={compareScenarioName}>
                  {formatCurrency(compareMetrics.outcomeDelta)}
                </td>
                <td
                  data-label="Differenz"
                  className={
                    delta.outcomeDeltaDiff === 0
                      ? styles.neutral
                      : delta.outcomeDeltaDiff > 0
                        ? styles.positive
                        : styles.negative
                  }
                >
                  {formatSignedCurrency(delta.outcomeDeltaDiff)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
