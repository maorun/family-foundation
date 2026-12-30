# Familienstiftung-Rechner

Ein deutschsprachiger Rechner zur modellhaften Vermögens- und Ergebnisplanung für eine Familienstiftung und die darlehensgebende Person. Die Anwendung ist eine Next.js-PWA; Berechnungen und gespeicherte Eingaben bleiben im Browser.

## Funktionen

- Schenkungsteuer zur Gründung anhand des Begünstigtenkreises, mit Freibeträgen sowie Stufentarif und Härtefallregelung nach §§ 15 und 19 ErbStG, Vorbehaltsnießbrauch (§ 14 BewG), Betriebsvermögen-Verschonung (§§ 13a/13b ErbStG) sowie optionalen späteren Zustiftungen (inkl. 10-Jahres-Zusammenrechnung & Freibetragserneuerung nach § 14 ErbStG)
- Stiftungskapital, einmalige Gründungskosten und laufende Verwaltungskosten (inkl. Detailaufschlüsselung nach Notar, Stiftungsaufsicht, Steuerberater, Jahresabschluss und Bankgebühren), Liquiditätsreserve (Cash-Puffer mit Zins & Opportunitätskosten) und Inflationsannahme
- Privates Darlehen mit Zins, Tilgung oder optional endfälliger Rückzahlung, Fremdvergleichs-Zinsoptimierung, Umschuldungs-Break-Even (Vorfälligkeitsentschädigung) sowie Quotenoptimierung Stifterdarlehen vs. Zustiftung
- ETF-Anlage (thesaurierend oder ausschüttend mit Ausschüttungsrendite, inkl. TER-Kostenvergleich) sowie optionale Direktaktien in der Stiftung (§ 8b KStG) und modellierte Besteuerung von Stiftung und privater Vergleichsperson
- Optional: Immobilie mit getrennten Gebäude-, Grundstücks- und Inventarwerten, Grunderwerbsteuer nach Bundesland (inkl. Standortvergleich bis zu 4 Standorte für Hebesatz & GrESt), Mieteinnahmen (Wachstum, Indexmiete oder Staffelmiete, inkl. Leerstandsquote), Photovoltaikanlage (§ 3 Nr. 72 EStG), nicht umlagefähigen laufenden Kosten, linearer/degressiver 5-%-AfA (§ 7 Abs. 5a EStG), kürzerer Restnutzungsdauer (§ 7 Abs. 4 Satz 2 EStG), Sonder-AfA (§ 7b EStG), Denkmal-AfA (§ 7i EStG), Instandhaltung (inkl. 15-%-Grenze für anschaffungsnahe Herstellungskosten nach § 6 Abs. 1 Nr. 1a EStG) und Analyse des optimalen Verkaufsjahres (§ 23 EStG)
- Optional: Ausschüttungen an Destinatäre (inkl. optimierter Aufteilung nach Sparer-Pauschbeträgen, Günstigerprüfung nach § 32d Abs. 6 EStG und Erbersatzsteuer-Timing vor dem 30-Jahres-Stichtag) und ein KfW-Darlehen im Vergleichsszenario zur Selbstnutzung
- Vergleich von Stiftung und privaten Szenarien (ETF-Anlage, Vermietung oder Selbstnutzung), Vermögensverlauf, Jahresübersicht, Steueraufschlüsselung nach Steuerart (inkl. gestapeltem Balken und CSV-Export), Amortisation der Strukturkosten vs. Steuerersparnis, Zielwertsuche für Break-Even und Sensitivitätsanalyse
- Szenarien speichern, direkt miteinander vergleichen, als JSON ex- und importieren sowie Vermögensverlauf als CSV exportieren

Die Eingaben umfassen unter anderem Renditen, Steuersätze, Betrachtungszeitraum, persönliche Besteuerung von Darlehenszinsen und den Umgang mit Überschüssen. Optionale Bereiche lassen sich in der Eingabemaske aktivieren.

### Startparameter über URL-Query-Parameter

Eingabefelder können optional direkt über URL-Query-Parameter (rein clientseitig im Browser) vorbefüllt werden, z. B. beim Absprung aus `maorun/buisness-calculation`:

- `initialCapital`: Stiftungskapital bei Gründung in € (Zahl ≥ 0)
- `etfReturnRate`: ETF-Rendite p.a. in % (Zahl ≥ 0)
- `inflationRate`: Inflationsrate p.a. in % (Zahl ≥ 0)
- `etfBasisInterestRate`: Gesetzlicher Basiszins in % (Zahl ≥ 0)
- `saverAllowance`: Sparer-Pauschbetrag in € (Zahl ≥ 0)
- `projectionYears`: Betrachtungszeitraum in Jahren (Ganzzahl 1–50)
- `source`: Optionaler Herkunftshinweis (bei `buisness-calculation` wird ein Hinweis-Banner angezeigt)

## Voraussetzungen

- Node.js (LTS empfohlen)
- npm

## Lokal starten

```bash
npm ci
npm run dev
```

Anschließend [http://localhost:3000](http://localhost:3000) öffnen. Im Entwicklungsmodus ist die Offline-Funktion der PWA deaktiviert.

Für einen Produktivbuild und den PWA-Betrieb:

```bash
npm run build
npm run start
```

Die Anwendung zunächst online aufrufen, damit der Service Worker und die benötigten Ressourcen geladen werden. Danach kann sie – abhängig von Browser und Installationsumgebung – als PWA installiert und offline verwendet werden.

## Daten und Datenschutz

Eingaben und gespeicherte Szenarien werden automatisch im lokalen Speicher des Browsers (`familienstiftung-rechner-v2`) abgelegt. Es gibt keine Konten- oder Synchronisierungsfunktion; Daten werden nicht zwischen Geräten übertragen. Das Löschen der Browserdaten kann gespeicherte Eingaben und Szenarien entfernen.

> **Hinweis zur Migration:** Die automatische Übernahme des früheren Speicherformats (`familienstiftung-rechner-v1`) wurde entfernt. Für den Austausch oder die Sicherung von Konfigurationen steht der JSON-Export und -Import zur Verfügung.

## Qualitätssicherung

```bash
npm run lint
npm run test
npm run build
```

## Hinweis zu den Berechnungen

Die Ergebnisse sind unverbindliche Modellrechnungen und keine Steuer-, Rechts- oder Anlageberatung. Sie hängen von den gewählten Eingaben und den im Rechner abgebildeten Annahmen ab; individuelle Sachverhalte und Änderungen der Rechtslage können zu anderen Ergebnissen führen. Vor Entscheidungen sollten die Annahmen und Ergebnisse mit qualifizierten Fachleuten geprüft werden.
