import { expect, test } from "@playwright/test";

test("renders production app, toggles real-estate mode, persists scenario across reload, and has zero console errors", async ({
  page,
}) => {
  const consoleErrors = [];
  const pageErrors = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Familienstiftung-Rechner/i })).toBeVisible();

  const realEstateToggle = page.getByLabel(/Immobilie in die Rechnung einbeziehen/i);
  await realEstateToggle.check();
  await expect(page.getByLabel(/Monatliche Miete/i)).toBeVisible();

  const scenarioInput = page.getByPlaceholder(/z\. B\. Konservativ/i);
  await scenarioInput.fill("E2E Rauchtest");
  await page.getByRole("button", { name: "Szenario speichern" }).click();
  await expect(page.getByRole("button", { name: /E2E Rauchtest/i })).toBeVisible();

  await page.waitForFunction(() => {
    const raw = window.localStorage.getItem("familienstiftung-rechner-v2");
    return Boolean(raw && raw.includes("E2E Rauchtest"));
  });

  await page.reload();
  await expect(page.getByRole("button", { name: /E2E Rauchtest/i })).toBeVisible();
  await expect(page.getByLabel(/Monatliche Miete/i)).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
