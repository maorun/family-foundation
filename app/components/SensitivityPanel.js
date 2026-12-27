import styles from "../page.module.css";
import { formatCurrency } from "../lib/projection";

function formatSignedCurrency(value) {
  if (value > 0) return `+${formatCurrency(value)}`;
  if (value < 0) return `−${formatCurrency(Math.abs(value))}`;
  return formatCurrency(0);
}

export default function SensitivityPanel({ projectionYears, sensitivityScenarios }) {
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
    </section>
  );
}
