import styles from "../page.module.css";

export default function SummaryCardsSection({ cards, onExportCsv, onPrint }) {
  return (
    <>
      <section className={`${styles.panel} ${styles.noPrint}`}>
        <h2>Export</h2>
        <div className={styles.scenarioActions}>
          <button type="button" onClick={onExportCsv} className={styles.taxStepAddButton}>
            CSV exportieren
          </button>
          <button type="button" onClick={onPrint} className={styles.taxStepAddButton}>
            Druckansicht / PDF
          </button>
        </div>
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
