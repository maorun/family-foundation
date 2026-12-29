import { describe, expect, it } from "vitest";
import { DEFAULT_FORM_VALUES } from "./constants";
import { calculateProjection, createProjectionInput, getRelationshipOption, validateFormValues } from "./projection";
import {
  compareScenarioMetrics,
  decodeConfigFromHash,
  encodeConfigToHash,
  exportScenariosToJson,
  extractScenarioMetrics,
  normalizeConfig,
  parseImportedScenariosJson,
} from "./scenarios";

describe("scenario JSON import and export", () => {
  it("round-trips exported scenarios through normalizeConfig", () => {
    const current = normalizeConfig({
      formValues: { ...DEFAULT_FORM_VALUES, initialCapital: "250000" },
      includeRealEstate: true,
    });
    const scenarios = [
      {
        name: "Konservativ",
        config: normalizeConfig({
          formValues: { ...DEFAULT_FORM_VALUES, etfReturnRate: "4" },
        }),
      },
    ];

    const json = exportScenariosToJson(scenarios, current);
    const imported = parseImportedScenariosJson(json);

    expect(imported.error).toBeNull();
    expect(imported.scenarios).toHaveLength(1);
    expect(imported.scenarios[0].name).toBe("Konservativ");
    expect(imported.scenarios[0].config.formValues.etfReturnRate).toBe("4");
    expect(imported.current.formValues.initialCapital).toBe("250000");
    expect(imported.current.includeRealEstate).toBe(true);
  });

  it("rejects malformed JSON with an error message", () => {
    const imported = parseImportedScenariosJson("{ invalid json");
    expect(imported.error).toBe("Ungültiges JSON-Format.");
    expect(imported.scenarios).toBeNull();
    expect(imported.current).toBeNull();
  });

  it("rejects scenario configs with invalid numeric form values", () => {
    const invalidPayload = JSON.stringify({
      version: 2,
      scenarios: [
        {
          name: "Ungültig",
          config: {
            formValues: { ...DEFAULT_FORM_VALUES, initialCapital: "-500" },
          },
        },
      ],
    });

    const imported = parseImportedScenariosJson(invalidPayload);
    expect(imported.error).toContain("initialCapital");
    expect(imported.scenarios).toBeNull();
  });
});

describe("side-by-side scenario comparison metrics", () => {
  it("extracts end-of-horizon metrics and computes deltas between two scenarios", () => {
    const baseRes = calculateProjection(
      createProjectionInput(
        validateFormValues({ ...DEFAULT_FORM_VALUES, initialCapital: "200000" }, false).input,
        getRelationshipOption("class1-children-only"),
        false,
        [{ fromYear: 1, rate: 0.42 }],
        false,
      ),
    );
    const higherRes = calculateProjection(
      createProjectionInput(
        validateFormValues({ ...DEFAULT_FORM_VALUES, initialCapital: "500000" }, false).input,
        getRelationshipOption("class1-children-only"),
        false,
        [{ fromYear: 1, rate: 0.42 }],
        false,
      ),
    );

    const baseMetrics = extractScenarioMetrics(baseRes, "etfOnly", false);
    const higherMetrics = extractScenarioMetrics(higherRes, "etfOnly", false);
    const delta = compareScenarioMetrics(higherMetrics, baseMetrics);

    expect(higherMetrics.combinedWealth).toBeGreaterThan(baseMetrics.combinedWealth);
    expect(delta.combinedWealthDelta).toBeCloseTo(
      higherMetrics.combinedWealth - baseMetrics.combinedWealth,
      6,
    );
    expect(delta.giftTaxDelta).toBeGreaterThan(0);
  });
});

describe("shareable URL hash encoding", () => {
  it("round-trips a scenario config through encodeConfigToHash and decodeConfigFromHash", () => {
    const config = normalizeConfig({
      formValues: { ...DEFAULT_FORM_VALUES, initialCapital: "750000", etfReturnRate: "6" },
      includeRealEstate: true,
      donorCount: 2,
    });
    const hash = encodeConfigToHash(config);
    expect(hash.startsWith("#config=")).toBe(true);

    const decoded = decodeConfigFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded.formValues.initialCapital).toBe("750000");
    expect(decoded.formValues.etfReturnRate).toBe("6");
    expect(decoded.includeRealEstate).toBe(true);
    expect(decoded.donorCount).toBe(2);
  });

  it("ignores malformed or invalid URL hash payloads safely", () => {
    expect(decodeConfigFromHash("")).toBeNull();
    expect(decodeConfigFromHash("#other=123")).toBeNull();
    expect(decodeConfigFromHash("#config=!!!not-base64!!!")).toBeNull();

    const invalidHash = encodeConfigToHash({
      formValues: { ...DEFAULT_FORM_VALUES, initialCapital: "-500" },
    });
    expect(decodeConfigFromHash(invalidHash)).toBeNull();
  });
});


