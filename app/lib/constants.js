export const FIELD_DEFINITIONS = [
  {
    id: "initialCapital",
    label: "Stiftungskapital bei Gründung (€)",
    min: 0,
    step: "1000",
    defaultValue: 100000,
  },
  {
    id: "foundationSetupCost",
    label: "Einmalige Gründungskosten (€)",
    min: 0,
    step: "100",
    defaultValue: 25000,
    helpText:
      "Einmalige Kosten für die Stiftungsgründung, z. B. Notar, Behörden und erforderliche Kapitalbindung.",
  },
  {
    id: "annualAdminCost",
    label: "Verwaltungskosten p.a. (€)",
    min: 0,
    step: "100",
    defaultValue: 1500,
  },
  {
    id: "inflationRate",
    label: "Inflationsrate p.a. (%)",
    min: 0,
    max: 20,
    step: "0.1",
    defaultValue: 2,
    helpText:
      "Jährliche Anpassungsrate für Mieteinnahmen und Verwaltungskosten (0 = keine Anpassung, 2 = 2 % p.a. Anstieg ab Jahr 2).",
  },
  {
    id: "loanAmount",
    label: "Darlehensbetrag (€)",
    min: 0,
    step: "1000",
    defaultValue: 300000,
  },
  {
    id: "loanInterestRate",
    label: "Darlehenszins p.a. (%)",
    min: 0,
    step: "0.1",
    defaultValue: 3,
  },
  {
    id: "loanRepaymentRate",
    label: "Tilgung p.a. (% vom Ursprungsdarlehen)",
    min: 0,
    step: "0.1",
    defaultValue: 2,
  },
  {
    id: "loanTermYears",
    label: "Laufzeit des Darlehens (Jahre)",
    min: 1,
    max: 200,
    step: "1",
    integer: true,
    defaultValue: 10,
    conditionalField: "bulletLoan",
  },
  {
    id: "buildingValue",
    label: "Gebäudewert (€)",
    min: 0,
    step: "1000",
    defaultValue: 200000,
    realEstate: true,
  },
  {
    id: "landValue",
    label: "Grundstückswert (€)",
    min: 0,
    step: "1000",
    defaultValue: 200000,
    realEstate: true,
  },
  {
    id: "realEstateTaxRate",
    label: "Grunderwerbsteuer (%)",
    min: 0,
    max: 10,
    step: "0.5",
    defaultValue: 5.0,
    realEstate: true,
    helpText: "Grunderwerbsteuer-Satz auf den Immobilienkaufpreis.",
  },
  {
    id: "monthlyRent",
    label: "Monatliche Miete (€)",
    min: 0,
    step: "50",
    defaultValue: 1500,
    realEstate: true,
  },
  {
    id: "depreciationRate",
    label: "AfA auf das Gebäude p.a. (%)",
    min: 0,
    step: "0.1",
    defaultValue: 2,
    realEstate: true,
    helpText: "Jährlicher AfA-Satz auf den abschreibungsfähigen Gebäudeanteil.",
  },
  {
    id: "propertyAppreciationRate",
    label: "Immobilien-Wertsteigerung p.a. (%)",
    min: 0,
    max: 20,
    step: "0.1",
    defaultValue: 0,
    realEstate: true,
  },
  {
    id: "propertyExitYear",
    label: "Geplantes Verkaufsjahr Immobilie (0 = kein Verkauf)",
    min: 0,
    max: 200,
    step: "1",
    integer: true,
    defaultValue: 0,
    realEstate: true,
  },
  {
    id: "gewerbesteuerHebesatz",
    label: "Gewerbesteuer-Hebesatz (%) (0 = erweiterte Kürzung § 9 Nr. 1 GewStG)",
    min: 0,
    max: 900,
    step: "10",
    defaultValue: 0,
    realEstate: true,
  },
  {
    id: "etfReturnRate",
    label: "ETF-Rendite p.a. (%)",
    min: 0,
    step: "0.1",
    defaultValue: 5,
  },
  {
    id: "etfCostRatio",
    label: "ETF-Kostenquote (TER) p.a. (%)",
    min: 0,
    max: 5,
    step: "0.01",
    defaultValue: 0,
  },
  {
    id: "etfBasisInterestRate",
    label: "Gesetzlicher Basiszins (Vorabpauschale) p.a. (%)",
    min: 0,
    step: "0.1",
    defaultValue: 2.5,
    helpText:
      "Gesetzlicher Basiszins zur Berechnung der ETF-Vorabpauschale (Basisertrag = ETF-Wert × 70 % × Basiszins).",
  },
  {
    id: "foundationEtfTaxRate",
    label: "ETF-Steuersatz Stiftung (%)",
    min: 0,
    max: 100,
    step: "0.1",
    defaultValue: 15,
    helpText: "Steuersatz auf die steuerpflichtigen ETF-Erträge der Stiftung.",
  },
  {
    id: "foundationEtfPartialExemption",
    label: "ETF-Teilfreistellung Stiftung (§ 20 InvStG) (%)",
    min: 0,
    max: 100,
    step: "1",
    defaultValue: 80,
    helpText:
      "Steuerfreie Teilfreistellung (§ 20 InvStG) für Stiftungs-ETFs, z. B. 80 % für Aktienfonds bei Körperschaften.",
  },
  {
    id: "privateEtfTaxRate",
    label: "ETF-Steuersatz Privat/Vergleich (%)",
    min: 0,
    max: 100,
    step: "0.1",
    defaultValue: 26.375,
    helpText:
      "Steuersatz auf die steuerpflichtigen ETF-Erträge der Privatperson/Vergleichsrechnung.",
  },
  {
    id: "privateEtfPartialExemption",
    label: "ETF-Teilfreistellung Privat/Vergleich (§ 20 InvStG) (%)",
    min: 0,
    max: 100,
    step: "1",
    defaultValue: 30,
    helpText:
      "Steuerfreie Teilfreistellung (§ 20 InvStG) für private ETFs, z. B. 30 % für Aktienfonds, 15 % für Mischfonds.",
  },
  {
    id: "saverAllowance",
    label: "Sparerpauschbetrag Privatperson (€/Jahr)",
    min: 0,
    step: "100",
    defaultValue: 1000,
    helpText: "Jährlicher steuerfreier Freibetrag auf Kapitalerträge der Privatperson.",
  },
  {
    id: "projectionYears",
    label: "Betrachtungszeitraum (Jahre)",
    min: 1,
    max: 200,
    step: "1",
    integer: true,
    defaultValue: 10,
  },
  {
    id: "annualDistribution",
    label: "Jährliche Ausschüttung an Destinatäre (€)",
    min: 0,
    step: "100",
    defaultValue: 0,
    distribution: true,
  },
  {
    id: "destinatarCount",
    label: "Anzahl Destinatäre",
    min: 1,
    max: 100,
    step: "1",
    integer: true,
    defaultValue: 1,
    distribution: true,
  },
  {
    id: "destinatarTaxRate",
    label: "Steuersatz auf Ausschüttungen (§ 20 Abs. 1 Nr. 9 EStG) (%)",
    min: 0,
    max: 100,
    step: "0.001",
    defaultValue: 26.375,
    distribution: true,
  },
  {
    id: "destinatarSaverAllowance",
    label: "Sparerpauschbetrag je Destinatär (€/Jahr)",
    min: 0,
    step: "100",
    defaultValue: 1000,
    distribution: true,
  },
  {
    id: "selfUseKfwLoanAmount",
    label: "KfW-Darlehensbetrag (€)",
    min: 0,
    step: "1000",
    defaultValue: 0,
    selfUse: true,
  },
  {
    id: "selfUseKfwLoanInterestRate",
    label: "KfW-Zinssatz p.a. (%)",
    min: 0,
    step: "0.01",
    defaultValue: 0.01,
    selfUse: true,
  },
  {
    id: "selfUseKfwLoanTermYears",
    label: "KfW-Laufzeit (Jahre)",
    min: 1,
    max: 50,
    step: "1",
    integer: true,
    defaultValue: 10,
    selfUse: true,
  },
];

// § 19 Abs. 1 ErbStG – Stufentarif für Schenkung- und Erbschaftsteuer
// Jede Stufe enthält die obere Wertgrenze (upTo) und den Steuersatz (rate).
// Der Satz gilt jeweils für den gesamten steuerpflichtigen Erwerb.
export const GIFT_TAX_BRACKETS = {
  I: [
    { upTo: 75_000, rate: 0.07 },
    { upTo: 300_000, rate: 0.11 },
    { upTo: 600_000, rate: 0.15 },
    { upTo: 6_000_000, rate: 0.19 },
    { upTo: 13_000_000, rate: 0.23 },
    { upTo: 26_000_000, rate: 0.27 },
    { upTo: Infinity, rate: 0.30 },
  ],
  II: [
    { upTo: 75_000, rate: 0.15 },
    { upTo: 300_000, rate: 0.20 },
    { upTo: 600_000, rate: 0.25 },
    { upTo: 6_000_000, rate: 0.30 },
    { upTo: 13_000_000, rate: 0.35 },
    { upTo: 26_000_000, rate: 0.40 },
    { upTo: Infinity, rate: 0.43 },
  ],
  III: [
    { upTo: 6_000_000, rate: 0.30 },
    { upTo: Infinity, rate: 0.50 },
  ],
};

// Schenkungsteuer-Tarif je Begünstigtenkreis gemäß § 15 und § 19 ErbStG.
// Der progressive Stufentarif wird über calculateGiftTaxByBrackets() angewendet.
export const RELATIONSHIP_OPTIONS = [
  {
    id: "class1-children-only",
    label: "Reine Kinder-Stiftung: ausschließlich Ehe-/Lebenspartner oder eigene Kinder (Steuerklasse I, Freibetrag 400.000 €)",
    shortLabel: "Steuerklasse I (400.000 €)",
    taxClass: "I",
    giftTaxAllowance: 400_000,
  },
  {
    id: "class1-multigeneration",
    label: "Mehrgenerationen-Stiftung: auch Enkel/Urenkel als (spätere) Begünstigte (Steuerklasse I, Freibetrag 100.000 €)",
    shortLabel: "Steuerklasse I (100.000 €)",
    taxClass: "I",
    giftTaxAllowance: 100_000,
  },
  {
    id: "class2",
    label: "Erweiterte Familie: z. B. Geschwister, Nichten/Neffen, Schwiegerkinder (Steuerklasse II, Freibetrag 20.000 €)",
    shortLabel: "Steuerklasse II (20.000 €)",
    taxClass: "II",
    giftTaxAllowance: 20_000,
  },
  {
    id: "class3",
    label: "Nicht verwandt / Dritte (Steuerklasse III, Freibetrag 20.000 €)",
    shortLabel: "Steuerklasse III (20.000 €)",
    taxClass: "III",
    giftTaxAllowance: 20_000,
  },
];

export const DEFAULT_RELATIONSHIP_ID = RELATIONSHIP_OPTIONS[0].id;

export const DEFAULT_PERSONAL_TAX_STEPS = [{ fromYear: "1", rate: "42" }];

// Erbersatzsteuer (§ 1 Abs. 1 Nr. 4 ErbStG): fiktive Erbschaft alle 30 Jahre
export const ERBERSATZ_CYCLE_YEARS = 30;
export const ERBERSATZ_CHILDREN = 2;
export const ERBERSATZ_CHILD_ALLOWANCE = 400_000; // Freibetrag je Kind, Steuerklasse I
export const ERBERSATZ_TAX_CLASS = "I"; // Steuerklasse für fiktive Kinder (§ 15 Abs. 1 Nr. 2 ErbStG)
export const ERBERSATZ_INSTALLMENT_INTEREST_RATE = 0.055; // 5,5 % Verrentungszinssatz gem. § 24 ErbStG
export const FOUNDATION_ETF_PARTIAL_EXEMPTION_RATE = 0.8; // 80 % gem. § 20 InvStG für körperschaftsteuerpflichtige Anleger (Aktienfonds)
export const PRIVATE_ETF_PARTIAL_EXEMPTION_RATE = 0.3; // 30 % gem. § 20 InvStG für private Anleger (Aktienfonds)
export const ETF_VORABPAUSCHALE_BASIS_FACTOR = 0.7; // 70 % gem. § 18 Abs. 3 InvStG
// Körperschaftsteuer (§ 23 Abs. 1 KStG) für Familienstiftungen
export const KST_RATE = 0.15;
export const SOLZ_ON_KST = 0.055; // Solidaritätszuschlag auf KSt
export const KST_COMBINED_RATE = KST_RATE * (1 + SOLZ_ON_KST); // 15,825 %
export const GEWERBESTEUER_MESSZAHL = 0.035; // 3,5 % gem. § 11 Abs. 2 GewStG

export const BUNDESLAENDER = [
  { name: "Baden-Württemberg", rate: 5.0 },
  { name: "Bayern", rate: 3.5 },
  { name: "Berlin", rate: 6.0 },
  { name: "Brandenburg", rate: 6.5 },
  { name: "Bremen", rate: 5.0 },
  { name: "Hamburg", rate: 5.5 },
  { name: "Hessen", rate: 6.0 },
  { name: "Mecklenburg-Vorpommern", rate: 6.0 },
  { name: "Niedersachsen", rate: 5.0 },
  { name: "Nordrhein-Westfalen", rate: 6.5 },
  { name: "Rheinland-Pfalz", rate: 5.0 },
  { name: "Saarland", rate: 6.5 },
  { name: "Sachsen", rate: 5.5 },
  { name: "Sachsen-Anhalt", rate: 5.0 },
  { name: "Schleswig-Holstein", rate: 6.5 },
  { name: "Thüringen", rate: 6.5 },
];

export const CHART_COORDINATE_PRECISION = 2;
export const CHART_Y_TICK_COUNT = 5;
export const CHART_MAX_X_TICKS = 8;
export const CHART_X_AXIS_LABEL_OFFSET = 24;
export const CHART_MIN_VALUE_FLOOR = 0;

export const DEFAULT_FORM_VALUES = Object.fromEntries(
  FIELD_DEFINITIONS.map((field) => [field.id, String(field.defaultValue)]),
);

const REAL_ESTATE_FIELD_IDS = new Set(
  FIELD_DEFINITIONS.filter((f) => f.realEstate).map((f) => f.id),
);

export const DISTRIBUTION_FIELD_IDS = new Set(
  FIELD_DEFINITIONS.filter((f) => f.distribution).map((f) => f.id),
);

export function getEffectiveFormValues(formValues, includeRealEstate, includeDistributions = false) {
  let result = formValues;
  if (!includeRealEstate) {
    const zeros = Object.fromEntries([...REAL_ESTATE_FIELD_IDS].map((id) => [id, "0"]));
    result = { ...result, ...zeros };
  }
  if (!includeDistributions) {
    // Disable distributions by zeroing the annual payout; other fields keep defaults for validation.
    result = { ...result, annualDistribution: "0" };
  }
  return result;
}

export const FOUNDATION_PRESETS = [
  {
    id: "pure-etf",
    label: "Vorlage: Reines ETF-Depot",
    description: "Startkapital + Darlehen vollständig in ETFs (ohne Immobilie)",
    config: {
      includeRealEstate: false,
      includeDistributions: false,
      donorCount: 1,
      formValues: {
        initialCapital: "150000",
        loanAmount: "300000",
        loanInterestRate: "3",
        loanRepaymentRate: "2",
        etfReturnRate: "6.5",
        projectionYears: "25",
      },
    },
  },
  {
    id: "rental-property",
    label: "Vorlage: Vermietete Immobilie",
    description: "Vermietetes Objekt in der Stiftung mit Darlehensfinanzierung",
    config: {
      includeRealEstate: true,
      includeDistributions: false,
      compareType: "rental",
      donorCount: 1,
      formValues: {
        initialCapital: "100000",
        loanAmount: "350000",
        loanInterestRate: "3.5",
        loanRepaymentRate: "2",
        buildingValue: "300000",
        landValue: "150000",
        monthlyRent: "1800",
        projectionYears: "25",
      },
    },
  },
  {
    id: "multi-gen",
    label: "Vorlage: Mehrgenerationen-Stiftung",
    description: "Zwei Stifter, höheres Stiftungskapital und laufende Ausschüttungen",
    config: {
      includeRealEstate: false,
      includeDistributions: true,
      donorCount: 2,
      formValues: {
        initialCapital: "400000",
        loanAmount: "400000",
        loanInterestRate: "3",
        loanRepaymentRate: "2",
        annualDistribution: "12000",
        destinatarCount: "2",
        projectionYears: "35",
      },
    },
  },
];

export const DEGRESSIVE_AFA_RATE = 0.05;

export const DEPRECIATION_METHOD_OPTIONS = [
  { id: "linear", label: "Linear (§ 7 Abs. 4 EStG)" },
  { id: "degressive", label: "Degressiv 5 % (§ 7 Abs. 5a EStG, inkl. Wechsel zu linear)" },
];

export const ETF_TYPE_OPTIONS = [
  { id: "accumulating", label: "Thesaurierend (Vorabpauschale)" },
  { id: "distributing", label: "Ausschüttend (jährliche Ausschüttung & Wiederanlage)" },
];

export const SONDER_AFA_7B_RATE = 0.05;
export const SONDER_AFA_7B_YEARS = 4;
export const SONDER_AFA_7B_COST_LIMIT_PER_SQM = 5200;
export const SONDER_AFA_7B_BASE_LIMIT_PER_SQM = 4000;
