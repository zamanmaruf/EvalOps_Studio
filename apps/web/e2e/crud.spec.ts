import { test, expect } from "@playwright/test";
import { loginAsDemo, selectFirstProject } from "./helpers";

test.describe("CRUD smoke", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsDemo(page);
    await selectFirstProject(page);
  });

  test("create dataset", async ({ page }) => {
    await page.getByRole("link", { name: "Datasets" }).click();
    await page.getByRole("link", { name: "Create Dataset" }).click();
    await expect(page.getByRole("heading", { name: /create dataset/i })).toBeVisible();

    const nameInput = page.locator('form').getByRole('textbox').first();
    await nameInput.fill("E2E Dataset " + Date.now());
    await page.getByRole("button", { name: /create dataset/i }).click();
    await expect(page).toHaveURL(/\/app\/datasets\/\d+/);
    await expect(page.getByRole("heading", { name: /e2e dataset/i })).toBeVisible();
  });

  test("create suite", async ({ page }) => {
    await page.getByRole("link", { name: "Suites" }).click();
    await page.getByRole("link", { name: "Create Suite" }).click();
    await expect(page.getByRole("heading", { name: /create suite/i })).toBeVisible();

    const form = page.locator("form");
    await form.getByRole("textbox").first().fill("E2E Suite " + Date.now());
    await form.getByRole("combobox").selectOption({ index: 1 });
    await expect(page.getByText(/version 1 \(\d+ items\)/i)).toBeVisible({ timeout: 5000 });
    await page.getByText(/version 1 \(\d+ items\)/i).locator("..").getByRole("checkbox").check();
    await page.getByText("required_fields").locator("..").getByRole("checkbox").check();
    await page.getByRole("button", { name: /create suite/i }).click();
    await expect(page).toHaveURL(/\/app\/suites/);
    await expect(page.getByRole("heading", { name: /suites/i })).toBeVisible();
  });

  test("create diff", async ({ page }) => {
    await page.getByRole("link", { name: "Diff" }).click();
    await page.getByRole("link", { name: "Create Diff" }).click();
    await expect(page.getByRole("heading", { name: /create diff/i })).toBeVisible();

    const form = page.locator("form");
    const combos = form.getByRole("combobox");
    const opts = await combos.first().locator("option").allTextContents();
    if (opts.length < 3) {
      test.skip();
      return;
    }
    await combos.nth(0).selectOption({ index: 1 });
    await combos.nth(1).selectOption({ index: 2 });
    await page.getByRole("button", { name: /create diff/i }).click();
    await expect(page).toHaveURL(/\/app\/diff\/\d+/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: /^diff \d+$/i })).toBeVisible({ timeout: 10000 });
  });
});
