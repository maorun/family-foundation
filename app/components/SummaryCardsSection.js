import styles from "../page.module.css";

export default function SummaryCardsSection({
  cards,
  onExportCsv,
  onExportSensitivityCsv,
  onPrint,
  includeCsvAssumptions = false,
  onIncludeCsvAssumptionsChange,
}) {
  return (
    <>
      <section className={`${styles.panel} ${styles.noPrint}`}>
        <h2>Export</h2>
        <div className={styles.scenarioActions}>
          <button type="button" onClick={onExportCsv} className={styles.taxStepAddButton}>
            CSV exportieren
          </button>
          <button
            type="button"
            onClick={onExportSensitivityCsv}
            className={styles.taxStepAddButton}
          >
            Sensitivität (CSV)
          </button>
          <button type="button" onClick={onPrint} className={styles.taxStepAddButton}>
            Druckansicht / PDF
          </button>
        </div>
        {onIncludeCsvAssumptionsChange && (
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={includeCsvAssumptions}
              onChange={(event) => onIncludeCsvAssumptionsChange(event.target.checked)}
            />
            <span>Eingabeparameter als Metadaten im CSV einschließen</span>
          </label>
        )}
      </section>

      <section>
        <div className={styles.cards}>
          {cards.map((card) => (
            <article key={card.title} className={styles.card}>
              <h3 className={styles.cardTitle}>{card.title}</h3>
              <div className={styles.value}>{card.value}</div>
              <div>{card.detail}</div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
