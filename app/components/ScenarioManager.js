import styles from "../page.module.css";

export default function ScenarioManager({
  scenarioNameInput,
  onScenarioNameInputChange,
  onSaveScenario,
  onExportScenariosJson,
  onImportScenariosJson,
  onCopyShareLink,
  scenarioFileInputRef,
  scenarioImportNotice,
  scenarios,
  activeScenarioName,
  onLoadScenario,
  onDeleteScenario,
}) {
  return (
    <div className={styles.taxStepsSection}>
      <span className={styles.fieldLabel}>Szenarien speichern</span>
      <p className={styles.hint}>
        Aktuelle Konfiguration unter einem Namen speichern und später wieder laden.
      </p>
      <div className={styles.scenarioActions}>
        <input
          id="scenarioNameInput"
          type="text"
          value={scenarioNameInput}
          onChange={(event) => onScenarioNameInputChange(event.target.value)}
          className={styles.fieldInput}
          placeholder="z. B. Konservativ"
        />
        <button type="button" onClick={onSaveScenario} className={styles.taxStepAddButton}>
          Szenario speichern
        </button>
        <button
          type="button"
          onClick={onExportScenariosJson}
          className={styles.taxStepAddButton}
        >
          Export (JSON)
        </button>
        <button
          type="button"
          onClick={() => scenarioFileInputRef.current?.click()}
          className={styles.taxStepAddButton}
        >
          Import (JSON)
        </button>
        {onCopyShareLink && (
          <button
            type="button"
            onClick={onCopyShareLink}
            className={styles.taxStepAddButton}
          >
            Link kopieren
          </button>
        )}
        <input
          ref={scenarioFileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={onImportScenariosJson}
          style={{ display: "none" }}
          aria-label="Szenarien als JSON importieren"
        />
      </div>
      {scenarioImportNotice && (
        <p
          className={scenarioImportNotice.type === "error" ? styles.errorText : styles.hint}
          role="status"
        >
          {scenarioImportNotice.text}
        </p>
      )}
      {scenarios.length > 0 && (
        <div className={styles.scenarioList}>
          {scenarios.map((scenario) => (
            <div key={scenario.name} className={styles.scenarioItem}>
              <button
                type="button"
                onClick={() => onLoadScenario(scenario.name)}
                className={styles.scenarioLoadButton}
              >
                {scenario.name}
                {activeScenarioName === scenario.name ? " (aktiv)" : ""}
              </button>
              <button
                type="button"
                onClick={() => onDeleteScenario(scenario.name)}
                className={styles.taxStepRemoveButton}
              >
                Löschen
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
