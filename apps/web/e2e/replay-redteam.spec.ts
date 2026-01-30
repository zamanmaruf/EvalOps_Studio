import { test, expect } from "@playwright/test";
import { loginAsDemo, selectFirstProject, selectFirstEnv } from "./helpers";

test.describe("Replay / Red-team create", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsDemo(page);
    await selectFirstProject(page);
    await selectFirstEnv(page);
  });

  test("New Replay form loads and submit creates replay", async ({ page }) => {
    await page.getByRole("link", { name: "Replay" }).click();
    await page.getByRole("link", { name: "Create Replay" }).click();
    await expect(page.getByRole("heading", { name: /create replay/i })).toBeVisible();

    const form = page.locator("form");
    const traceSelect = form.getByRole("combobox").first();
    await expect(traceSelect).toBeVisible();
    const opts = await traceSelect.locator("option").allTextContents();
    if (opts.length < 2) {
      await expect(page.getByText(/select a project and environment|no traces/i)).toBeVisible();
      return;
    }
    await traceSelect.selectOption({ index: 1 });
    await form.locator('input[type="url"]').fill("https://example.com/chat");
    await page.getByRole("button", { name: /create replay/i }).click();
    await expect(page).toHaveURL(/\/app\/replay\/\d+/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: /^replay \d+$/i })).toBeVisible();
  });

  test("New Red-team run form loads and submit creates run", async ({ page }) => {
    await page.getByRole("link", { name: "Red-team" }).click();
    await page.getByRole("link", { name: "Create run" }).click();
    await expect(page.getByRole("heading", { name: /create red-team run/i })).toBeVisible();

    const form = page.locator("form");
    await form.locator('input[type="url"]').fill("https://example.com/chat");
    await page.getByRole("button", { name: /create run/i }).click();
    await expect(page).toHaveURL(/\/app\/redteam\/runs\/\d+/, { timeout: 15000 });
    await expect(page.getByText(/loading/i)).not.toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("heading", { name: /red-team run \d+/i })).toBeVisible({ timeout: 10000 });
  });
});
