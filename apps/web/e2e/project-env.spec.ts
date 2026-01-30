import { test, expect } from "@playwright/test";
import { loginAsDemo, selectFirstProject, selectFirstEnv } from "./helpers";

test.describe("Project / Environment", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsDemo(page);
  });

  test("select project from header dropdown", async ({ page }) => {
    await selectFirstProject(page);
    const projectSelect = page.getByRole("combobox").first();
    await expect(projectSelect).not.toHaveValue("");
  });

  test("select environment from header dropdown", async ({ page }) => {
    await selectFirstProject(page);
    await selectFirstEnv(page);
    const envSelect = page.getByRole("combobox").nth(1);
    await expect(envSelect).not.toHaveValue("");
  });

  test("Traces page shows project/env-dependent state", async ({ page }) => {
    await selectFirstProject(page);
    await selectFirstEnv(page);
    await page.getByRole("link", { name: "Traces" }).click();
    await expect(page.getByRole("heading", { name: /traces/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/loading traces/i)).not.toBeVisible({ timeout: 10000 });
    const main = page.locator("main");
    const hasContent =
      (await main.getByText(/select a project and environment/i).isVisible()) ||
      (await main.getByText(/no traces yet/i).isVisible()) ||
      (await main.getByRole("table").isVisible());
    expect(hasContent).toBe(true);
  });
});
