import { test, expect } from "@playwright/test";
import { loginAsDemo, selectFirstProject, selectFirstEnv } from "./helpers";

test.describe("Detail pages", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsDemo(page);
    await selectFirstProject(page);
    await selectFirstEnv(page);
  });

  test("trace detail", async ({ page }) => {
    await page.getByRole("link", { name: "Traces" }).click();
    await expect(page.getByRole("heading", { name: /traces/i })).toBeVisible();
    await expect(page.getByText(/loading traces/i)).not.toBeVisible({ timeout: 10000 });
    const traceLink = page.locator("main").locator('a[href^="/app/traces/"]').first();
    if (!(await traceLink.isVisible())) {
      await expect(
        page.getByText(/select a project and environment|no traces yet/i)
      ).toBeVisible();
      return;
    }
    await traceLink.click();
    await expect(page).toHaveURL(/\/app\/traces\/\d+/);
    await expect(page.getByRole("heading", { name: /^trace \d+$/i })).toBeVisible();
  });

  test("dataset detail", async ({ page }) => {
    await page.getByRole("link", { name: "Datasets" }).click();
    await expect(page.getByRole("heading", { name: /datasets/i })).toBeVisible();
    await expect(page.getByText(/loading datasets/i)).not.toBeVisible({ timeout: 10000 });
    const datasetLink = page.locator('a[href^="/app/datasets/"]').filter({ has: page.getByRole("heading", { level: 3 }) }).first();
    if (!(await datasetLink.isVisible())) {
      await expect(page.getByText(/no datasets yet|select a project/i)).toBeVisible();
      return;
    }
    await datasetLink.click();
    await expect(page).toHaveURL(/\/app\/datasets\/\d+/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("eval run detail", async ({ page }) => {
    await page.getByRole("link", { name: "Eval Runs" }).click();
    await expect(page.getByRole("heading", { name: /eval runs/i })).toBeVisible();
    const runLink = page.locator("main").locator('a[href^="/app/evals/"]').first();
    if (!(await runLink.isVisible())) {
      await expect(page.getByText(/no eval runs|loading/i)).toBeVisible();
      return;
    }
    await runLink.click();
    await expect(page).toHaveURL(/\/app\/evals\/\d+/);
    await expect(page.getByText(/loading/i)).not.toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("heading", { name: /eval run \d+/i })).toBeVisible({ timeout: 10000 });
  });

  test("diff detail", async ({ page }) => {
    await page.getByRole("link", { name: "Diff" }).click();
    await expect(page.getByRole("heading", { name: /diffs/i })).toBeVisible();
    const diffLink = page.locator('a[href^="/app/diff/"]').filter({ hasNot: page.getByText("Create Diff") }).first();
    if (!(await diffLink.isVisible())) {
      await expect(page.getByText(/no diffs yet|create a diff/i)).toBeVisible();
      return;
    }
    await diffLink.click();
    await expect(page).toHaveURL(/\/app\/diff\/\d+/);
    await expect(page.getByRole("link", { name: /← diffs/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("heading", { name: /diff \d+/i })).toBeVisible({ timeout: 5000 });
  });

  test("replay list and detail when present", async ({ page }) => {
    await page.getByRole("link", { name: "Replay" }).click();
    await expect(page.getByRole("heading", { name: /replays/i })).toBeVisible();
    const replayLink = page.locator('a[href^="/app/replay/"]').filter({ hasNot: page.getByText("Create Replay") }).first();
    if (!(await replayLink.isVisible())) {
      await expect(page.getByText(/no replays yet|select project|create a replay/i)).toBeVisible();
      return;
    }
    await replayLink.click();
    await expect(page).toHaveURL(/\/app\/replay\/\d+/);
    await expect(page.getByRole("heading", { name: /^replay \d+$/i })).toBeVisible();
  });

  test("red-team list and detail when present", async ({ page }) => {
    await page.getByRole("link", { name: "Red-team" }).click();
    await expect(page.getByRole("heading", { name: /red-team/i })).toBeVisible();
    const runLink = page.locator('a[href^="/app/redteam/runs/"]').first();
    if (!(await runLink.isVisible())) {
      await expect(page.getByText(/no red-team runs|select project|create a run/i)).toBeVisible();
      return;
    }
    await runLink.click();
    await expect(page).toHaveURL(/\/app\/redteam\/runs\/\d+/);
    await expect(page.getByText(/loading/i)).not.toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("heading", { name: /red-team run \d+/i })).toBeVisible({ timeout: 10000 });
  });
});
