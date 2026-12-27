import styles from "../page.module.css";
import { formatCurrency } from "../lib/projection";

export default function StickyFooter({ breakEven, projectionYears, wealthDiff }) {
  return (
    <footer className={`${styles.stickyFooter} ${styles.noPrint}`}>
      <div className={styles.stickyFooterItem}>
        <span className={styles.stickyFooterLabel}>Break-Even:</span>
        {breakEven ? (
          <span className={`${styles.stickyFooterValue} ${styles.stickyFooterPositive}`}>
            Jahr {breakEven.year}
          </span>
        ) : (
          <span className={styles.stickyFooterValue}>nicht erreicht</span>
        )}
      </div>
      <div className={styles.stickyFooterItem}>
        <span className={styles.stickyFooterLabel}>
          Vermögensunterschied Jahr {projectionYears}:
        </span>
        <span
          className={`${styles.stickyFooterValue} ${wealthDiff >= 0 ? styles.stickyFooterPositive : styles.stickyFooterNegative}`}
        >
          {wealthDiff >= 0 ? "+" : ""}
          {formatCurrency(wealthDiff)}
        </span>
      </div>
    </footer>
  );
}
