import { describe, expect, it } from "vitest";
import { DEFAULT_FORM_VALUES } from "./constants";
import {
  exportScenariosToJson,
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
