# Roadmap

This file lists the open work for `family-foundation`, a German family foundation and asset-planning calculator (Next.js, React, JavaScript PWA).
The app models gift tax, foundation corporate tax, private loans, ETF investments, real estate, distributions, and comparison scenarios in the browser.
The list uses priorities. Priority 1 is the highest priority.
Do the work in priority order, unless the maintainer gives a different order.

Rules for this file:

- Write in ASD-STE100 Simplified Technical English.
- Add one entry for each open item. Do not give an entry a status. Each entry in this file is open.
- Do not number the entries. Numbering forces renumbering when an entry changes place.
- Remove an entry in the pull request that completes it. Describe the finished feature in `README.md`.
- Each entry names the code location, the problem, the goal, and the acceptance test.
- Each entry has an `Area` line with its tags. Write each tag in lowercase, and use a hyphen inside a tag, for example `tech-debt`. Separate the tags with a comma. Give each entry 2 to 4 tags. Write this line also for each new entry that you add or generate.
- Use a tag that another entry in this file already uses. Add a new tag only for a subject that no tag covers.
- Each entry has a `Rank` line with the model, the total score, the four single scores, and the effort size. See "Rules for ranking".
- Put each entry in the priority that matches its total score. Order the entries inside a priority by total score, highest first. For equal scores, put the smaller effort first. Put a dependency above the entry that needs it.
- Priority 1 is the exception. It holds faults that give a wrong calculation result or break local data, and has no score band.
- Keep `No open entry.` in a priority section that has no open item.
- Keep all data and calculations in the browser. Do not add user accounts, cloud storage, or external tracking.
- Do not record review findings in this file. Name them in the review report and in the pull request description.

## Priority 1: Faults that give a wrong result

No open entry.

## Priority 2

### Trigger CI on the default branch (`master`)

- **Rank:** Maintenance model. Total 31/40 (reach 10, safety 9, speed 6, unblocks 6). Effort S. Estimate.
- **Area:** ci, tech-debt.
- **Code:** `.github/workflows/ci.yml` (`on.push.branches`).
- **Problem:** `.github/workflows/ci.yml` runs on pushes to `main` only, while the default branch of this repository is `master`. Pushes to `master` skip lint, unit tests, and production build checks.
- **Goal:** Add `master` to `on.push.branches` in `.github/workflows/ci.yml`.
- **Acceptance test:** `lint-and-test-and-build` runs on pull requests and on pushes to `master`.

### Split `app/lib/projection.js` into domain modules

- **Rank:** Maintenance model. Total 30/40 (reach 9, safety 7, speed 6, unblocks 8). Effort L. Estimate.
- **Area:** architecture, tech-debt.
- **Code:** `app/lib/projection.js`, new modules under `app/lib/` (`constants.js`, `tax.js`, `etf.js`, `validation.js`, `chart.js`), `app/page.js`.
- **Problem:** `app/lib/projection.js` has 1,645 lines and mixes tax constants, input validation, ETF Vorabpauschale helpers, SVG path helpers, and `calculateProjection` in one file.
- **Goal:** Split `app/lib/projection.js` into focused domain modules and re-export the public API from `app/lib/projection.js` so existing imports continue to work.
- **Acceptance test:** `npm run lint`, `npm run test`, and `npm run build` pass with identical outputs from `calculateProjection`.

### JSON import and export for scenarios

- **Rank:** Feature model. Total 29/40 (use 9, tax 2, harmony 9, safety 9). Effort S. Estimate.
- **Area:** feature, export, scenarios.
- **Code:** `app/page.js` (`normalizeConfig`, `toScenarioConfig`, `STORAGE_KEY_V2`), `app/lib/projection.js`.
- **Problem:** Users can save scenarios only in browser `localStorage`. Clearing browser data or switching devices removes all saved configurations.
- **Goal:** Add JSON export and import buttons in the scenario manager. Validate imported payloads with `normalizeConfig` and `validateFormValues` before saving.
- **Acceptance test:** A unit test checks that an exported scenario JSON round-trips through `normalizeConfig` and that malformed JSON shows an error without corrupting saved scenarios.

### Split `app/page.js` into feature components

- **Rank:** Maintenance model. Total 29/40 (reach 8, safety 6, speed 7, unblocks 8). Effort L. Estimate.
- **Area:** architecture, tech-debt, ui.
- **Code:** `app/page.js`, new components under `app/components/` (input form, chart panel, yearly overview table, sensitivity panel, scenario manager).
- **Problem:** `app/page.js` has 2,909 lines and holds all UI state, `localStorage` persistence, charts, tables, sensitivity analysis, and forms in one file.
- **Goal:** Extract each major section of `app/page.js` into dedicated components under `app/components/` while keeping all state transitions deterministic.
- **Acceptance test:** `npm run lint`, `npm run test`, and `npm run build` pass, and all UI sections behave identically.

### Loss carryforward for foundation KSt and private ETF losses

- **Rank:** Feature model. Total 28/40 (use 7, tax 9, harmony 7, safety 5). Effort M. Estimate.
- **Area:** feature, tax, etf.
- **Code:** `app/lib/projection.js` (`calculateProjection`, `applyEtfYear`), `app/lib/projection.test.js`.
- **Problem:** Negative taxable income in the foundation (for example from high maintenance events or loan interest) and realized ETF losses are clamped to zero in the same year instead of carrying forward (§ 10d EStG, § 8 Abs. 1 KStG).
- **Goal:** Track separate loss carryforward balances for foundation corporate tax and private capital gains, and offset positive taxable income in subsequent years.
- **Acceptance test:** `app/lib/projection.test.js` checks that a foundation loss in year 1 reduces KSt in year 2.

### Multiple donors for foundation gift tax allowance

- **Rank:** Feature model. Total 28/40 (use 8, tax 9, harmony 6, safety 5). Effort M. Estimate.
- **Area:** feature, tax.
- **Code:** `app/lib/projection.js` (`RELATIONSHIP_OPTIONS`, `calculateGiftTaxByBrackets`, `calculateProjection`), `app/page.js`.
- **Problem:** Gift tax at foundation setup assumes a single donor. When two parents endow a family foundation together, each parent has a separate personal allowance (§ 16 ErbStG).
- **Goal:** Add an option for two equal donors at setup so the personal gift tax allowance and bracket progression apply per donor.
- **Acceptance test:** `app/lib/projection.test.js` checks that two donors with 800,000 € initial capital in tax class I pay 0 € gift tax.

### Teilfreistellung for equity ETFs (§ 20 InvStG)

- **Rank:** Feature model. Total 27/40 (use 7, tax 9, harmony 6, safety 5). Effort M. Estimate.
- **Area:** feature, tax, etf.
- **Code:** `app/lib/projection.js` (`FIELD_DEFINITIONS`, `applyEtfYear`, `computeEtfSaleTaxData`, `calculateProjection`), `app/page.js`.
- **Problem:** Users must manually adjust ETF tax rates to model the 30 % Teilfreistellung for private equity ETFs or the 15 % exemption for corporate foundations (§ 20 Abs. 1 InvStG).
- **Goal:** Add explicit Teilfreistellung fields or presets (0 %, 15 %, 30 %) for foundation and private ETF investments and apply them to Vorabpauschale and realized gains.
- **Acceptance test:** `app/lib/projection.test.js` checks that a 30 % Teilfreistellung reduces taxable Vorabpauschale and realized ETF sale gains by 30 %.

### Side-by-side scenario comparison view

- **Rank:** Feature model. Total 27/40 (use 9, tax 2, harmony 8, safety 8). Effort M. Estimate.
- **Area:** feature, scenarios, ui, chart.
- **Code:** `app/page.js` (`calculateResultFromConfig`, `STORAGE_KEY_V2`), `app/page.module.css`.
- **Problem:** Users can save multiple scenarios, but only one scenario is visible at a time. Comparing two foundation structures requires switching back and forth.
- **Goal:** Allow selecting a second saved scenario as a comparison baseline and display end-of-horizon metrics and wealth deltas side by side.
- **Acceptance test:** Selecting a second scenario displays both scenario totals and their difference without modifying the active scenario.

### Component and UI integration tests with Testing Library

- **Rank:** Maintenance model. Total 26/40 (reach 7, safety 9, speed 5, unblocks 5). Effort M. Estimate.
- **Area:** testing, ui, tech-debt.
- **Code:** `package.json`, new `vitest.config.mjs`, new `app/page.test.js`.
- **Problem:** Only `app/lib/projection.test.js` has automated tests. Form interactions, conditional fields, `localStorage` migration, and CSV export in `app/page.js` have no test coverage.
- **Goal:** Add `@testing-library/react` and `jsdom` to `devDependencies` and write integration tests for form inputs, real-estate toggle, and scenario storage.
- **Acceptance test:** `npm run test` runs both domain unit tests and UI integration tests and passes.

## Priority 3

### Property value appreciation rate in real-estate mode

- **Rank:** Feature model. Total 25/40 (use 7, tax 5, harmony 7, safety 6). Effort S. Estimate.
- **Area:** feature, real-estate, tax.
- **Code:** `app/lib/projection.js` (`FIELD_DEFINITIONS`, `calculateProjection`), `app/page.js`.
- **Problem:** The real-estate model does not provide a dedicated annual property appreciation rate while keeping AfA tied to the initial building cost.
- **Goal:** Add an optional annual property appreciation rate (%) that compounds the market value of the property in the wealth overview while keeping AfA based on the initial `buildingValue`.
- **Acceptance test:** `app/lib/projection.test.js` checks that AfA remains unchanged when property appreciation is above 0 % and net wealth reflects the appreciated property value.

### Erbersatzsteuer installment payment option (§ 24 ErbStG)

- **Rank:** Feature model. Total 25/40 (use 7, tax 7, harmony 6, safety 5). Effort M. Estimate.
- **Area:** feature, tax, etf.
- **Code:** `app/lib/projection.js` (`ERBERSATZ_CYCLE_YEARS`, `calculateProjection`), `app/page.js`.
- **Problem:** Every 30 years, Erbersatzsteuer (§ 1 Abs. 1 Nr. 4 ErbStG) is deducted as a single lump sum. The model does not support the statutory 30-year installment option (§ 24 ErbStG).
- **Goal:** Add a toggle to pay Erbersatzsteuer either as a lump sum in year 30 or in annual installments with statutory interest under § 24 ErbStG.
- **Acceptance test:** `app/lib/projection.test.js` checks that installment mode spreads the Erbersatzsteuer cash outflow across multiple years instead of a single year.

### Spekulationsfrist comparison for private real-estate exit (§ 23 EStG)

- **Rank:** Feature model. Total 24/40 (use 6, tax 8, harmony 6, safety 4). Effort M. Estimate.
- **Area:** feature, real-estate, tax.
- **Code:** `app/lib/projection.js` (`calculateProjection`), `app/page.js`.
- **Problem:** The comparison does not show the tax difference when selling a private property tax-free after 10 years (§ 23 EStG) versus selling inside the foundation, where gains remain subject to KSt.
- **Goal:** Add an optional property exit year to compare after-tax sale proceeds for private ownership and foundation ownership.
- **Acceptance test:** `app/lib/projection.test.js` checks that a private property sale in year 11 incurs 0 € capital gains tax while a foundation sale taxes the gain above book value.

### Type-check JavaScript files with `tsconfig.json` (`checkJs`)

- **Rank:** Maintenance model. Total 24/40 (reach 8, safety 7, speed 5, unblocks 4). Effort M. Estimate.
- **Area:** tech-debt, ci, testing.
- **Code:** new `tsconfig.json`, `package.json` (`typecheck` script), `.github/workflows/ci.yml`, `app/lib/projection.js`.
- **Problem:** The repository uses plain JavaScript without static type checking. Refactors to `calculateProjection` inputs and result objects can introduce silent `undefined` errors.
- **Goal:** Add `tsconfig.json` with `allowJs: true` and `checkJs: true`, add JSDoc type annotations for core projection types, and run `npm run typecheck` in CI.
- **Acceptance test:** `npm run typecheck` exits with code 0 and `.github/workflows/ci.yml` executes it.

### Real vs. nominal (inflation-adjusted) wealth toggle

- **Rank:** Feature model. Total 23/40 (use 8, tax 1, harmony 7, safety 7). Effort S. Estimate.
- **Area:** feature, chart, ui.
- **Code:** `app/page.js` (`calculateResultFromConfig`, chart and table rendering), `app/lib/projection.js`.
- **Problem:** Charts and yearly overview rows show nominal euro values only. Over 30 or more years, nominal totals hide real purchasing power.
- **Goal:** Add a toggle between nominal values and inflation-adjusted real values (discounted by `inflationRate`) for the wealth chart and KPI cards.
- **Acceptance test:** `app/lib/projection.test.js` checks that real wealth in year `n` equals nominal wealth divided by `(1 + inflationRate) ^ n`.

### Church tax (Kirchensteuer) on private capital gains and distributions

- **Rank:** Feature model. Total 23/40 (use 5, tax 8, harmony 6, safety 4). Effort S. Estimate.
- **Area:** feature, tax.
- **Code:** `app/lib/projection.js` (`BUNDESLAENDER`, `FIELD_DEFINITIONS`, `calculateProjection`), `app/page.js`.
- **Problem:** Private Abgeltungsteuer and Destinatär distributions do not model optional Kirchensteuer (8 % in Bayern and Baden-Württemberg, 9 % in other Bundesländer).
- **Goal:** Add an optional Kirchensteuer selector (0 %, 8 %, 9 %) that computes the reduced effective Abgeltungsteuer rate under § 32d Abs. 1 EStG.
- **Acceptance test:** `app/lib/projection.test.js` checks the effective Abgeltungsteuer rate with 8 % and 9 % Kirchensteuer.

### Automated service worker cache versioning

- **Rank:** Maintenance model. Total 22/40 (reach 5, safety 8, speed 5, unblocks 4). Effort S. Estimate.
- **Area:** pwa, tech-debt.
- **Code:** `public/sw.js` (`CACHE_NAME`), `next.config.mjs`, `package.json`.
- **Problem:** `public/sw.js` hardcodes `CACHE_NAME = "family-foundation-v1"`. New builds deployed without updating that string can serve stale cached assets.
- **Goal:** Inject or generate a build-specific cache version during `npm run build` so each release invalidates older service worker caches.
- **Acceptance test:** `npm run build` produces a distinct cache key for new builds and `activate` deletes older caches.

### Break-even year indicator for foundation vs. private wealth

- **Rank:** Feature model. Total 22/40 (use 7, tax 2, harmony 7, safety 6). Effort S. Estimate.
- **Area:** feature, chart, ui.
- **Code:** `app/page.js` (`calculateOutcomeDelta`), `app/lib/projection.js`.
- **Problem:** Users must inspect the yearly table manually to find the first year when the foundation overtakes the private comparison scenario after setup and gift tax costs.
- **Goal:** Compute the break-even year, show it in the summary KPIs, and mark it on the wealth comparison SVG chart.
- **Acceptance test:** `app/lib/projection.test.js` checks the break-even year for an early crossover, a late crossover, and no crossover within the projection horizon.

### 2D sensitivity matrix (ETF return vs. loan interest rate)

- **Rank:** Feature model. Total 21/40 (use 7, tax 2, harmony 6, safety 6). Effort M. Estimate.
- **Area:** feature, chart, ui.
- **Code:** `app/page.js` (sensitivity analysis section), `app/lib/projection.js`, `app/page.module.css`.
- **Problem:** The sensitivity section varies one parameter at a time. Users cannot see how the combined spread between `etfReturnRate` and `loanInterestRate` changes the outcome delta.
- **Goal:** Add a 5x5 matrix table varying ETF return and loan interest rate around the active values and highlight positive and negative deltas.
- **Acceptance test:** The matrix renders 25 deterministic delta values matching `calculateProjection` for each parameter pair.

## Priority 4

### Print-friendly PDF report stylesheet (`@media print`)

- **Rank:** Feature model. Total 20/40 (use 7, tax 0, harmony 5, safety 8). Effort S. Estimate.
- **Area:** feature, export, ui.
- **Code:** `app/page.module.css`, `app/globals.css`, `app/page.js`.
- **Problem:** Printing the page or saving as PDF from the browser includes interactive form controls, buttons, and wide tables that clip at page edges.
- **Goal:** Add `@media print` styles and a print action button that hide interactive controls and format KPIs, charts, and the yearly table cleanly for A4 printing.
- **Acceptance test:** Print preview hides interactive buttons and renders the overview table without horizontal clipping.

### Shareable URL hash for scenario parameters

- **Rank:** Feature model. Total 20/40 (use 7, tax 0, harmony 6, safety 7). Effort S. Estimate.
- **Area:** feature, scenarios, export.
- **Code:** `app/page.js` (`normalizeConfig`, `toScenarioConfig`).
- **Problem:** Sharing a calculation with a tax advisor or family member requires copying every input field manually or sending raw values.
- **Goal:** Add a button that encodes the active configuration into the URL hash (`#config=...`) without any server request, and load valid hash parameters on startup.
- **Acceptance test:** A unit test checks that encoding and decoding a scenario config round-trips through `normalizeConfig` and ignores malformed hash payloads safely.

### Keyboard navigation and ARIA labels for SVG charts

- **Rank:** Feature model. Total 19/40 (use 5, tax 0, harmony 6, safety 8). Effort S. Estimate.
- **Area:** accessibility, chart, ui.
- **Code:** `app/page.js` (SVG chart rendering), `app/page.module.css`.
- **Problem:** The SVG wealth and cashflow charts lack `role="img"`, descriptive `aria-label` summaries, and keyboard-focusable data points for screen readers.
- **Goal:** Add `role="img"`, `<title>`, `<desc>`, and keyboard-accessible focus markers for chart points.
- **Acceptance test:** UI tests verify that each chart SVG has a non-empty accessible name and description.

### Gewerbesteuer option for non-exempt foundation activities

- **Rank:** Feature model. Total 19/40 (use 4, tax 7, harmony 4, safety 4). Effort M. Estimate.
- **Area:** feature, tax, real-estate.
- **Code:** `app/lib/projection.js` (`FIELD_DEFINITIONS`, `calculateProjection`), `app/page.js`.
- **Problem:** The foundation model applies KSt and SolZ only. If the extended trade tax deduction (§ 9 Nr. 1 S. 2 GewStG) does not apply, Gewerbesteuer applies in addition to KSt.
- **Goal:** Add an optional Gewerbesteuer toggle with a Hebesatz input (%) for foundation rental and operating income.
- **Acceptance test:** `app/lib/projection.test.js` checks that enabling Gewerbesteuer with a 400 % Hebesatz adds 14 % trade tax (3.5 % * 400 %) to the foundation tax burden.

### CSV export with input assumptions and sensitivity table

- **Rank:** Feature model. Total 18/40 (use 5, tax 0, harmony 7, safety 6). Effort S. Estimate.
- **Area:** feature, export.
- **Code:** `app/page.js` (CSV export helpers).
- **Problem:** The CSV export includes only the yearly projection rows. Active input assumptions and sensitivity results are missing from exported files.
- **Goal:** Add an option to include active input parameters as metadata rows or export the sensitivity table as CSV with proper semicolon escaping and UTF-8 BOM.
- **Acceptance test:** A unit test checks that the generated CSV string escapes semicolons and quotes correctly and starts with a UTF-8 BOM.

### Dynamic interest rate steps for loan refinancing

- **Rank:** Feature model. Total 18/40 (use 5, tax 3, harmony 6, safety 4). Effort M. Estimate.
- **Area:** feature, loan.
- **Code:** `app/lib/projection.js` (`validatePersonalTaxSteps`, `calculateProjection`), `app/page.js`.
- **Problem:** The private loan uses a single fixed interest rate (`loanInterestRate`) for the whole horizon, even when fixed-interest periods end after 10 or 15 years.
- **Goal:** Add optional year-based interest rate steps (matching the pattern of `personalTaxSteps`) for follow-up financing periods.
- **Acceptance test:** `app/lib/projection.test.js` checks that an interest step starting in year 11 updates loan interest and lender taxable interest from year 11 onward.

### Validation summary banner with field focus jump

- **Rank:** Feature model. Total 17/40 (use 6, tax 0, harmony 5, safety 6). Effort S. Estimate.
- **Area:** ui, accessibility.
- **Code:** `app/page.js` (`validateFormValues`, form inputs), `app/page.module.css`.
- **Problem:** When an invalid input is inside a collapsed or off-screen form section, users do not immediately see why the results fell back to `DEFAULT_RESULT`.
- **Goal:** Display a clickable validation banner above the results panel that opens the target section and moves focus to the invalid field.
- **Acceptance test:** Entering an invalid negative number renders the banner, and clicking the error item focuses the matching input element.

### Move `FIELD_HELP_TEXT_BY_ID` into `FIELD_DEFINITIONS`

- **Rank:** Maintenance model. Total 16/40 (reach 4, safety 4, speed 5, unblocks 3). Effort S. Estimate.
- **Area:** tech-debt, architecture.
- **Code:** `app/lib/projection.js` (`FIELD_DEFINITIONS`), `app/page.js` (`FIELD_HELP_TEXT_BY_ID`).
- **Problem:** Field labels, bounds, and defaults live in `FIELD_DEFINITIONS` in `app/lib/projection.js`, while help texts live separately in `FIELD_HELP_TEXT_BY_ID` in `app/page.js`.
- **Goal:** Move `helpText` into `FIELD_DEFINITIONS` so all field metadata lives in one source of truth.
- **Acceptance test:** `app/lib/projection.test.js` checks that every defined `helpText` in `FIELD_DEFINITIONS` is a non-empty string.

## Priority 5

### Preset templates for common foundation setups

- **Rank:** Feature model. Total 15/40 (use 6, tax 0, harmony 4, safety 5). Effort S. Estimate.
- **Area:** feature, scenarios, ui.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** New users start from one default form state and must change multiple fields to explore common setups such as pure ETF, rental property, or multi-generation endowment.
- **Goal:** Add three curated preset buttons that populate starting parameters without overwriting saved user scenarios.
- **Acceptance test:** Selecting each preset updates the form state and passes `validateFormValues`.

### Offline status indicator and PWA update prompt

- **Rank:** Feature model. Total 14/40 (use 4, tax 0, harmony 4, safety 6). Effort S. Estimate.
- **Area:** pwa, ui.
- **Code:** `app/page.js` (`ServiceWorkerRegistration`), `public/sw.js`.
- **Problem:** Users who install the PWA see no indicator when offline or when a new service worker version is waiting to activate.
- **Goal:** Show a subtle offline badge when `navigator.onLine` is false and a reload prompt when an updated service worker enters the `waiting` state.
- **Acceptance test:** A UI test with mocked `navigator.onLine` and service worker events checks that both indicators render and dismiss cleanly.

### End-to-end smoke test with Playwright

- **Rank:** Maintenance model. Total 13/40 (reach 4, safety 6, speed 2, unblocks 1). Effort M. Estimate.
- **Area:** testing, ci.
- **Code:** `package.json`, new `playwright.config.mjs`, new `e2e/smoke.spec.js`, `.github/workflows/ci.yml`.
- **Problem:** Unit tests do not verify that the built Next.js application renders in a real browser without console errors and persists scenarios across reloads.
- **Goal:** Add a minimal Playwright smoke test that starts the production server, toggles real-estate mode, saves a scenario, reloads, and asserts zero console errors.
- **Acceptance test:** Running the Playwright smoke test against `npm run start` passes locally and in CI.

### Remove legacy `v1` localStorage migration

- **Rank:** Maintenance model. Total 11/40 (reach 2, safety 3, speed 4, unblocks 2). Effort S. Estimate.
- **Area:** tech-debt.
- **Code:** `app/page.js` (`STORAGE_KEY_V1`, `STORAGE_KEY_V2`).
- **Problem:** `app/page.js` still carries `STORAGE_KEY_V1` migration code alongside `STORAGE_KEY_V2`.
- **Goal:** Remove `STORAGE_KEY_V1` migration after a documented deprecation notice in `README.md`.
- **Acceptance test:** `npm run lint`, `npm run test`, and `npm run build` pass after removing `STORAGE_KEY_V1`.

## Rules for ranking

Rate each entry with one of two models. Each model has four criteria. Each criterion has a value from 0 to 10. The total score is the sum, with a maximum of 40.
Both models use the same scale. Therefore, one priority table applies to both models.
Effort does not add to the total. Give the effort as a size: S (one small pull request), M (one large pull request), L (several pull requests).

**Feature model.** Use it for an entry that changes the calculation or the user interface:

1. **Use:** How much does the idea help a typical user plan a family foundation and compare scenarios?
2. **Tax:** How much does the idea improve the accuracy or coverage of German tax rules?
3. **Harmony:** How well does the idea extend existing calculations, state, and UI?
4. **Safety:** How small is the risk of a wrong calculation or a privacy problem? 10 means no risk.

**Maintenance model.** Use it for an entry that changes code structure, tests, PWA packaging, or tooling with no direct change to calculation outputs:

1. **Reach:** How many modules or features gain from the change?
2. **Safety:** How many bugs or regressions does the change prevent or find?
3. **Speed:** How much does the change speed up the daily work of maintainers?
4. **Unblocks:** How many other entries need this entry or become cheaper after it?

If an entry fits neither model, add a model here first. Do not reinterpret the criteria of a model.

The mark `Estimate` means that the maintainer did not rate the entry. Replace the estimate when the maintainer rates the entry.

Put a new entry in the priority that matches its total score:

| Total score | Priority |
|---|---|
| 26 or more | 2 |
| 21 to 25 | 3 |
| 16 to 20 | 4 |
| below 16 | 5 |

Follow these rules for each new feature:

- Keep all calculations deterministic and client-side.
- Model German tax law only.
- Write unit tests for new calculation functions in `app/lib/`.
- Run `npm run lint`, `npm run test`, and `npm run build` before every pull request.
