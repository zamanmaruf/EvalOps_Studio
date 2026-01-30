import { test, expect } from "@playwright/test";
import { loginAsDemo } from "./helpers";

test.describe("Dashboard", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsDemo(page);
  });

  test("shows widgets and View all links", async ({ page }) => {
    await expect(page.getByRole("heading", { name: /dashboard/i })).toBeVisible();
    await expect(page.getByText(/loading/i)).not.toBeVisible({ timeout: 15000 });

    const widgets = [
      "Recent traces",
      "Recent eval runs",
      "Recent diffs",
      "Recent replays",
      "Recent red-team runs",
    ];
    for (const title of widgets) {
      await expect(page.getByRole("heading", { name: title, level: 2 })).toBeVisible();
    }
    const viewAllLinks = page.getByRole("link", { name: "View all" });
    await expect(viewAllLinks.first()).toBeVisible();
    expect(await viewAllLinks.count()).toBeGreaterThanOrEqual(1);
  });

  test("View all Traces navigates to traces list", async ({ page }) => {
    await expect(page.getByText(/loading/i)).not.toBeVisible({ timeout: 15000 });
    const tracesWidget = page.getByRole("heading", { name: "Recent traces" }).locator("../..");
    await tracesWidget.getByRole("link", { name: "View all" }).click();
    await expect(page).toHaveURL(/\/app\/traces/);
    await expect(page.getByRole("heading", { name: /traces/i })).toBeVisible();
  });
});
