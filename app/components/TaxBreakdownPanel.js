import styles from "../page.module.css";
import { formatCurrency } from "../lib/projection";

function formatSignedCurrency(value) {
  if (value > 0) return `+${formatCurrency(value)}`;
  if (value < 0) return `−${formatCurrency(Math.abs(value))}`;
  return formatCurrency(0);
}

export default function TaxBreakdownPanel({
  taxBreakdown,
  projectionYears,
  compareScenarioLabel,
}) {
  if (!taxBreakdown) return null;

  const { items, foundation, private: privateTotals, foundationTotal, privateTotal } = taxBreakdown;
  const maxTotal = Math.max(foundationTotal, privateTotal, 1);

  const bars = [
    {
      id: "foundation",
      label: "Stiftungspfad",
      totals: foundation,
      total: foundationTotal,
    },
    {
      id: "private",
      label: `Vergleichspfad (${compareScenarioLabel})`,
      totals: privateTotals,
      total: privateTotal,
    },
  ];

  return (
    <section className={styles.panel}>
      <h2>Steueraufschlüsselung nach Steuerart (Jahre 0–{projectionYears})</h2>
      <p className={styles.hint}>
        Summe aller gezahlten Steuern je Steuerart über den gesamten Betrachtungszeitraum für den
        Stiftungspfad (Stiftung, Darlehensgeber, Destinatäre) und den aktiven Vergleichspfad.
      </p>

      <div className={styles.taxBarList} role="img" aria-label="Gestapelte Steuerbalken für Stiftungspfad und Vergleichspfad">
        {bars.map((bar) => (
          <div key={bar.id} className={styles.taxBarRow}>
            <div className={styles.taxBarHeader}>
              <span>{bar.label}</span>
              <strong>{formatCurrency(bar.total)}</strong>
            </div>
            <div className={styles.taxBarTrack}>
              {items.map((item) => {
                const amount = bar.totals[item.key] ?? 0;
                if (amount <= 0) return null;
                const widthPercent = (amount / maxTotal) * 100;
                return (
                  <div
                    key={item.key}
                    className={styles.taxBarSegment}
                    style={{
                      width: `${widthPercent}%`,
                      backgroundColor: item.color,
                    }}
                    title={`${item.label}: ${formatCurrency(amount)}`}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className={styles.taxLegend}>
        {items.map((item) => (
          <span key={item.key} className={styles.taxLegendItem}>
            <span
              className={styles.taxLegendSwatch}
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            />
            {item.label}
          </span>
        ))}
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead className={styles.tableHead}>
            <tr>
              <th>Steuerart</th>
              <th>Stiftungspfad</th>
              <th>Vergleichspfad</th>
              <th>Differenz (Stiftung − Vergleich)</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const fVal = foundation[item.key] ?? 0;
              const pVal = privateTotals[item.key] ?? 0;
              const diff = fVal - pVal;
              return (
                <tr key={item.key}>
                  <td>{item.label}</td>
                  <td>{formatCurrency(fVal)}</td>
                  <td>{formatCurrency(pVal)}</td>
                  <td
                    className={
                      diff === 0 ? styles.neutral : diff < 0 ? styles.positive : styles.negative
                    }
                  >
                    {formatSignedCurrency(diff)}
                  </td>
                </tr>
              );
            })}
            <tr>
              <td>
                <strong>Summe Steuern</strong>
              </td>
              <td>
                <strong>{formatCurrency(foundationTotal)}</strong>
              </td>
              <td>
                <strong>{formatCurrency(privateTotal)}</strong>
              </td>
              <td
                className={
                  foundationTotal - privateTotal === 0
                    ? styles.neutral
                    : foundationTotal - privateTotal < 0
                      ? styles.positive
                      : styles.negative
                }
              >
                <strong>{formatSignedCurrency(foundationTotal - privateTotal)}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
