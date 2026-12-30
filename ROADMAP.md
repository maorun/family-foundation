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

### Tax breakdown by tax type

- **Rank:** Feature model. Total 33/40 (use 8, tax 7, harmony 9, safety 9). Effort S. Estimate.
- **Area:** tax, ui, export.
- **Code:** `app/lib/projection.js`, `app/page.js`, `app/lib/csv.js`.
- **Problem:** The app shows the total wealth of each structure. It does not show how much of each tax type the family pays. The user cannot see which tax causes the largest cost.
- **Goal:** Add the sum of each tax type over the full period: gift tax, Erbersatzsteuer, corporate tax with solidarity surcharge, trade tax, capital gains tax, church tax, Grunderwerbsteuer, and the personal tax of the lender. Show the sums as a table and a stacked bar for the foundation and for the private path. Add the sums to the CSV export.
- **Acceptance test:** A unit test checks that the sum of the tax types is equal to the total tax in the yearly rows. The UI shows one row for each tax type. The CSV export contains the same values.

### Cost of the structure against tax savings

- **Rank:** Feature model. Total 32/40 (use 9, tax 7, harmony 8, safety 8). Effort M. Estimate.
- **Area:** cost, tax, ui.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The foundation has formation costs and yearly administration costs. The app does not compare these costs with the tax that the foundation saves against the private path. The user cannot see if the structure pays back.
- **Goal:** Calculate the cumulative structure cost and the cumulative tax saving for each year. Show a KPI with the return on the structure cost and the first year in which the tax saving is larger than the structure cost.
- **Acceptance test:** A unit test with known costs and taxes gives the correct return and payback year. If the tax saving is never larger than the cost, the KPI shows "no payback".

### Degressive depreciation for new residential buildings

- **Rank:** Feature model. Total 31/40 (use 7, tax 8, harmony 8, safety 8). Effort S. Estimate.
- **Area:** real-estate, tax.
- **Code:** `app/lib/projection.js`, `app/lib/constants.js`, `app/page.js`.
- **Problem:** The app uses only linear depreciation (AfA). For new residential buildings, § 7 Abs. 5a EStG permits 5 % degressive depreciation. The app understates the early tax saving.
- **Goal:** Add a depreciation method option: linear or degressive 5 %. Permit a change from degressive to linear when linear gives a higher amount. Apply the method in the foundation and in the private path.
- **Acceptance test:** A unit test checks the yearly depreciation for the first 3 years and the year of the change to linear. The sum of all depreciation is not larger than the building value.

### Additional endowments over time

- **Rank:** Feature model. Total 31/40 (use 8, tax 8, harmony 7, safety 8). Effort M. Estimate.
- **Area:** tax, scenarios.
- **Code:** `app/lib/projection.js`, `app/lib/tax.js`, `app/page.js`.
- **Problem:** The app models one endowment at the start. Families often add capital in later years (Zustiftung). The app cannot model the gift tax and the growth of these additional payments.
- **Goal:** Add a list of additional endowments with year, amount, and donor. Calculate the gift tax for each payment. Add the payment to the foundation capital in that year.
- **Acceptance test:** A unit test with one additional endowment in year 5 gives the correct gift tax and a higher foundation capital from year 5. A scenario without additional endowments gives the same result as before.

### Arm's-length loan interest optimizer

- **Rank:** Feature model. Total 31/40 (use 9, tax 8, harmony 7, safety 7). Effort M. Estimate.
- **Area:** loan, tax, scenarios.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The loan interest moves wealth between the lender and the foundation. The user must find the best interest rate by hand. A rate outside the arm's-length range can cause a hidden gift or a hidden distribution.
- **Goal:** Let the user set a minimum and a maximum arm's-length interest rate. Calculate the total family wealth after tax for each rate in steps of 0.1 percentage points. Show the rate with the highest total family wealth. Show a warning that the user must document the arm's-length range.
- **Acceptance test:** A unit test with a fixed scenario returns the rate with the highest total wealth. The result is always inside the given range. The same input always gives the same result.

### Accumulating against distributing ETF

- **Rank:** Feature model. Total 31/40 (use 7, tax 8, harmony 8, safety 8). Effort M. Estimate.
- **Area:** etf, tax.
- **Code:** `app/lib/etf.js`, `app/lib/projection.js`, `app/page.js`.
- **Problem:** The app models an accumulating ETF with Vorabpauschale. A distributing ETF has a different tax timing and different use of the saver allowance. The user cannot compare the two fund types.
- **Goal:** Add a fund type option: accumulating or distributing with a distribution yield. Tax the distributions each year with partial exemption. Reinvest the net distribution. Show the difference in final wealth.
- **Acceptance test:** A unit test checks the yearly tax of a distributing ETF. With a distribution yield of 0 %, the result is equal to the accumulating ETF.

### Distribution split across family members

- **Rank:** Feature model. Total 31/40 (use 8, tax 7, harmony 8, safety 8). Effort M. Estimate.
- **Area:** distributions, tax.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The user sets the distribution for each beneficiary by hand. The user cannot see the split that uses the saver allowance of each beneficiary in the best way.
- **Goal:** Add an option that splits a total distribution amount across the beneficiaries. Fill the unused saver allowance of each beneficiary first. Split the remaining amount by a ratio. Show the tax saving against an equal split.
- **Acceptance test:** A unit test with 3 beneficiaries and different allowances gives the expected split and a tax that is not higher than the equal split.

### Most favourable tax test for beneficiaries

- **Rank:** Feature model. Total 30/40 (use 6, tax 9, harmony 8, safety 7). Effort S. Estimate.
- **Area:** distributions, tax.
- **Code:** `app/lib/tax.js`, `app/lib/projection.js`, `app/page.js`.
- **Problem:** The app taxes distributions with the flat 25 % capital gains tax. A beneficiary with a low personal tax rate can apply for the most favourable tax test (§ 32d Abs. 6 EStG). The app overstates the tax for students and retired persons.
- **Goal:** Add an optional personal tax rate for each beneficiary. Use the lower value of the flat tax and the personal tax when the option is on.
- **Acceptance test:** A unit test with a personal tax rate of 14 % gives a lower tax than the flat tax. A personal tax rate above 25 % gives the flat tax.

### Renewal of the gift tax allowance after 10 years

- **Rank:** Feature model. Total 30/40 (use 8, tax 9, harmony 7, safety 6). Effort M. Estimate.
- **Area:** tax, scenarios.
- **Code:** `app/lib/tax.js`, `app/lib/projection.js`, `app/page.js`.
- **Problem:** The gift tax allowances become available again after 10 years (§ 14 ErbStG). The app does not add gifts in the 10-year period and does not show when a new allowance is available. Needs "Additional endowments over time".
- **Goal:** Add all gifts from the same donor in a 10-year period. Calculate the gift tax on the sum and subtract the tax that the donor paid before. Suggest a payment plan that uses the full allowance every 10 years.
- **Acceptance test:** A unit test with two gifts 5 years apart gives the tax on the sum. A unit test with two gifts 11 years apart uses the allowance two times.

### Acquisition-related production costs

- **Rank:** Feature model. Total 29/40 (use 6, tax 9, harmony 7, safety 7). Effort S. Estimate.
- **Area:** real-estate, tax.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The app deducts maintenance in full or over several years. If the maintenance in the first 3 years is more than 15 % of the building value, § 6 Abs. 1 Nr. 1a EStG adds it to the building cost. The app then overstates the tax saving.
- **Goal:** Check the 15 % limit for maintenance events in the first 3 years. Add the costs to the depreciation base when the limit is exceeded. Show a warning with the amount above the limit.
- **Acceptance test:** A unit test with 16 % maintenance in year 2 moves the cost to the depreciation base. A unit test with 14 % keeps the immediate deduction.

### Direct shares in the foundation

- **Rank:** Feature model. Total 29/40 (use 7, tax 9, harmony 6, safety 7). Effort M. Estimate.
- **Area:** tax, etf.
- **Code:** `app/lib/projection.js`, `app/lib/tax.js`, `app/page.js`.
- **Problem:** A foundation that holds direct shares pays corporate tax on only 5 % of dividends and gains (§ 8b KStG). Dividends from holdings below 10 % are fully taxable (§ 8b Abs. 4 KStG). The app models only ETFs and cannot show this advantage.
- **Goal:** Add a direct share portfolio with dividend yield, price growth, and holding size. Apply § 8b KStG to gains and to dividends from holdings of 10 % or more. Apply the trade tax addition for holdings below 15 %.
- **Acceptance test:** A unit test checks the tax on a gain with the 95 % exemption. A unit test checks that a dividend from a 5 % holding is fully taxable.

### Best year to sell the property

- **Rank:** Feature model. Total 29/40 (use 8, tax 6, harmony 7, safety 8). Effort M. Estimate.
- **Area:** real-estate, scenarios.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The app compares one exit year. The user cannot see which sale year gives the highest wealth after tax, costs, and the speculation period.
- **Goal:** Calculate the wealth after a sale for each year of the period. Show the year with the highest wealth and a chart of the wealth for each sale year.
- **Acceptance test:** A unit test with a fixed scenario returns the best sale year. In the private path, a sale after the 10-year period has no tax on the gain.

### Sonder-AfA for new rental housing

- **Rank:** Feature model. Total 28/40 (use 6, tax 8, harmony 7, safety 7). Effort S. Estimate.
- **Area:** real-estate, tax.
- **Code:** `app/lib/projection.js`, `app/lib/constants.js`, `app/page.js`.
- **Problem:** § 7b EStG gives 5 % special depreciation for 4 years on new rental housing below a cost limit. The app does not model it.
- **Goal:** Add a Sonder-AfA option. Check the cost limit and the limit of the assessment base. Add the special depreciation to the normal depreciation.
- **Acceptance test:** A unit test checks the depreciation for years 1 to 5. A building above the cost limit gets no special depreciation.

### Minimum capital for break-even

- **Rank:** Feature model. Total 28/40 (use 8, tax 4, harmony 8, safety 8). Effort M. Estimate.
- **Area:** scenarios, ui.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The break-even KPI shows the year in which the foundation is better than the private path. The user cannot see the minimum capital or the minimum rent that makes the foundation better in a given year.
- **Goal:** Add a goal-seek function. The user selects a target year and one input: start capital, rent, or ETF return. The function finds the lowest value that gives break-even in the target year with a bisection search.
- **Acceptance test:** A unit test checks that the found value gives break-even in the target year and that a value 1 % lower does not. The function returns "not found" if no value in the range gives break-even.

## Priority 3

### Shorter remaining useful life

- **Rank:** Feature model. Total 25/40 (use 6, tax 7, harmony 7, safety 5). Effort S. Estimate.
- **Area:** real-estate, tax.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** With an expert report, the owner can use a shorter useful life and a higher depreciation rate (§ 7 Abs. 4 Satz 2 EStG). The app uses only the standard rate.
- **Goal:** Add an optional remaining useful life in years. Calculate the depreciation rate from this value. Show a note that the tax office needs an expert report.
- **Acceptance test:** A unit test with a remaining useful life of 25 years gives 4 % depreciation. An empty field gives the standard rate.

### Separate price for inventory

- **Rank:** Feature model. Total 25/40 (use 6, tax 7, harmony 7, safety 5). Effort S. Estimate.
- **Area:** real-estate, tax, cost.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** Movable items such as a kitchen are not subject to Grunderwerbsteuer. They also have a shorter useful life. The app applies the transfer tax and the building depreciation to the full price.
- **Goal:** Add an inventory amount. Exclude it from the Grunderwerbsteuer base. Depreciate it over a separate useful life.
- **Acceptance test:** A unit test checks the lower Grunderwerbsteuer and the separate depreciation. An inventory amount of 0 gives the same result as before.

### Running property costs

- **Rank:** Feature model. Total 25/40 (use 7, tax 5, harmony 7, safety 6). Effort S. Estimate.
- **Area:** real-estate, cost.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The app models maintenance events. It does not model yearly costs that the owner cannot pass to the tenant, for example property management and non-allocable Grundsteuer. The app overstates the net rent.
- **Goal:** Add yearly non-allocable costs with an inflation rate. Deduct them from the rent as a tax-deductible expense.
- **Acceptance test:** A unit test checks the lower net rent and the lower taxable income. Costs of 0 give the same result as before.

### Lower ETF cost ratio

- **Rank:** Feature model. Total 25/40 (use 7, tax 2, harmony 8, safety 8). Effort S. Estimate.
- **Area:** etf, cost.
- **Code:** `app/lib/etf.js`, `app/lib/projection.js`, `app/page.js`.
- **Problem:** The app uses one ETF cost ratio (TER). The user cannot see how much a cheaper fund adds to the final wealth.
- **Goal:** Add a comparison cost ratio. Show the difference in final wealth and the sum of fund costs for both cost ratios.
- **Acceptance test:** A unit test checks that a lower cost ratio gives a higher final wealth. Equal cost ratios give a difference of 0.

### Refinancing break-even

- **Rank:** Feature model. Total 25/40 (use 7, tax 4, harmony 7, safety 7). Effort M. Estimate.
- **Area:** loan, real-estate, cost.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** A bank loan with a fixed rate has a prepayment penalty (Vorfälligkeitsentschädigung). The user cannot see if a refinancing at a lower rate pays back.
- **Goal:** Add a refinancing year, a new rate, and a prepayment penalty. Compare the total interest and penalty with the original loan. Show the payback year.
- **Acceptance test:** A unit test with a known penalty gives the correct payback year. A new rate that is equal to the old rate shows "no payback".

### Location comparison for trade tax and transfer tax

- **Rank:** Feature model. Total 25/40 (use 6, tax 6, harmony 7, safety 6). Effort M. Estimate.
- **Area:** tax, scenarios.
- **Code:** `app/lib/constants.js`, `app/lib/projection.js`, `app/page.js`.
- **Problem:** The trade tax multiplier and the Grunderwerbsteuer rate depend on the location. The user must change the values by hand to compare locations.
- **Goal:** Let the user select up to 4 locations with multiplier and federal state. Calculate the final wealth for each location. Show the results in one table.
- **Acceptance test:** A unit test checks that a lower multiplier gives a higher final wealth. The table shows one row for each location.

### Erbersatzsteuer timing

- **Rank:** Feature model. Total 25/40 (use 6, tax 7, harmony 6, safety 6). Effort M. Estimate.
- **Area:** tax, distributions.
- **Code:** `app/lib/projection.js`, `app/lib/tax.js`, `app/page.js`.
- **Problem:** The Erbersatzsteuer uses the foundation assets every 30 years. Distributions before this date decrease the base. The user cannot see the effect of higher distributions before the date.
- **Goal:** Add an option to increase distributions in the years before an Erbersatzsteuer date. Compare the Erbersatzsteuer and the tax on the distributions. Show the net effect for the family.
- **Acceptance test:** A unit test checks that higher distributions before the date give a lower Erbersatzsteuer. The net effect includes the tax on the distributions.

### Loan against endowment

- **Rank:** Feature model. Total 25/40 (use 7, tax 7, harmony 6, safety 5). Effort M. Estimate.
- **Area:** loan, tax, scenarios.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The founder can give capital as an endowment or as a loan to the foundation. A loan has no gift tax and gives interest income, but the founder pays personal tax on the interest. The user cannot compare different ratios of loan and endowment.
- **Goal:** Add a ratio of loan to endowment from 0 % to 100 %. Calculate the total family wealth for each ratio in steps of 10 %. Show the best ratio.
- **Acceptance test:** A unit test checks that a ratio of 0 % gives no loan and a ratio of 100 % gives no gift tax. The best ratio is the ratio with the highest total family wealth.

### Rent indexation

- **Rank:** Feature model. Total 24/40 (use 6, tax 3, harmony 8, safety 7). Effort S. Estimate.
- **Area:** real-estate, scenarios.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The app increases the rent with one growth rate. An index rent follows the consumer price index. A stepped rent increases on fixed dates. The user cannot model these contracts.
- **Goal:** Add a rent model option: growth rate, index rent linked to the inflation input, or stepped rent with steps by year.
- **Acceptance test:** A unit test checks the rent for each model. The growth rate model gives the same result as before.

### Gift with reserved usufruct

- **Rank:** Feature model. Total 24/40 (use 6, tax 8, harmony 5, safety 5). Effort L. Estimate.
- **Area:** tax, real-estate.
- **Code:** `app/lib/tax.js`, `app/lib/constants.js`, `app/lib/projection.js`, `app/page.js`.
- **Problem:** A donor can keep the usufruct of a gifted asset. The capitalized usufruct decreases the gift value (§ 14 BewG). The app uses the full value.
- **Goal:** Add a usufruct option with the age of the donor and the yearly yield. Calculate the capitalized value with the official multiplier table. Subtract it from the gift value. Give the yield to the donor until the end of the usufruct.
- **Acceptance test:** A unit test checks the capitalized value for a known age and yield. The gift tax is lower than without usufruct.

### Formation and administration cost details

- **Rank:** Feature model. Total 23/40 (use 6, tax 3, harmony 7, safety 7). Effort S. Estimate.
- **Area:** cost, ui.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The app uses one value for the administration costs. The real costs have several items: notary, supervisory authority, tax adviser, annual accounts, and bank fees. The user cannot see which item causes the largest cost.
- **Goal:** Add one input for each cost item with an inflation rate. Show the sum and the share of each item. Use the sum in the calculation.
- **Acceptance test:** A unit test checks that the sum of the items is equal to the cost in the calculation. Old scenarios with one value give the same result.

### Cash reserve yield

- **Rank:** Feature model. Total 23/40 (use 6, tax 3, harmony 7, safety 7). Effort M. Estimate.
- **Area:** cost, scenarios.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The foundation needs a cash reserve for costs and repairs. The app does not model the reserve and its interest. The user cannot see the cost of too much idle cash.
- **Goal:** Add a cash reserve as a number of months of costs and an interest rate. Calculate the tax on the interest. Show the lost return against the ETF return.
- **Acceptance test:** A unit test checks the reserve amount and the taxed interest. A reserve of 0 months gives the same result as before.

## Priority 4

### Vacancy and rent loss

- **Rank:** Feature model. Total 20/40 (use 6, tax 1, harmony 7, safety 6). Effort S. Estimate.
- **Area:** real-estate, cost.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** The app assumes rent for each month. Vacancy and tenant change cause rent loss. The app overstates the income.
- **Goal:** Add a yearly vacancy rate in percent. Decrease the rent by this rate.
- **Acceptance test:** A unit test with 5 % vacancy gives 95 % of the rent. A rate of 0 % gives the same result as before.

### Solar power system on the property

- **Rank:** Feature model. Total 20/40 (use 4, tax 6, harmony 4, safety 6). Effort M. Estimate.
- **Area:** real-estate, tax.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** Income from small solar power systems is free of income tax (§ 3 Nr. 72 EStG). The app cannot model the investment and the income.
- **Goal:** Add an optional solar power system with cost, yearly yield, and useful life. Treat the income as tax-free within the legal limits.
- **Acceptance test:** A unit test checks the income without tax within the limits. A system above the limit shows a warning.

### Relief for business assets

- **Rank:** Feature model. Total 19/40 (use 4, tax 7, harmony 4, safety 4). Effort L. Estimate.
- **Area:** tax.
- **Code:** `app/lib/tax.js`, `app/lib/projection.js`, `app/page.js`.
- **Problem:** A founder can give shares of a family business. §§ 13a and 13b ErbStG give a relief of 85 % or 100 % for business assets. The app cannot model this.
- **Goal:** Add a business asset value and a relief option. Check the payroll rule and the holding period. Add the tax back if the conditions fail.
- **Acceptance test:** A unit test checks the gift tax with 85 % relief. A unit test checks the back tax when the holding period fails.

### Depreciation for listed buildings

- **Rank:** Feature model. Total 16/40 (use 3, tax 6, harmony 4, safety 3). Effort M. Estimate.
- **Area:** real-estate, tax.
- **Code:** `app/lib/projection.js`, `app/page.js`.
- **Problem:** § 7i EStG gives a higher depreciation for modernization costs of listed buildings: 9 % for 8 years and 7 % for 4 years. The app does not model it.
- **Goal:** Add a modernization cost for a listed building. Apply the § 7i EStG rates to this cost.
- **Acceptance test:** A unit test checks the depreciation for years 1 to 12. The sum is equal to the modernization cost.

## Priority 5

No open entry.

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
