import type { Page } from "@playwright/test";

export const DEMO_EMAIL = "demo@evalops.local";
export const DEMO_PASSWORD = "demo1234";

export async function loginAsDemo(page: Page): Promise<void> {
  await page.goto("/app/login");
  await page.getByLabel(/email/i).waitFor({ state: "visible", timeout: 15000 });
  await page.getByLabel(/email/i).fill(DEMO_EMAIL);
  await page.getByLabel(/password/i).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/app\/?$/);
}

/** Wait for project combobox, then select first available project (by label "Demo Project" or index 0). */
export async function selectFirstProject(page: Page): Promise<void> {
  const projectSelect = page.getByRole("combobox").first();
  await projectSelect.waitFor({ state: "visible", timeout: 15000 });
  await projectSelect.locator("option").first().waitFor({ state: "attached", timeout: 10000 });
  const opts = await projectSelect.locator("option").allTextContents();
  const demoIdx = opts.findIndex((t) => /demo project/i.test(t));
  if (demoIdx >= 0) {
    await projectSelect.selectOption({ index: demoIdx });
  } else if (opts.length > 0) {
    await projectSelect.selectOption({ index: 0 });
  }
}

/** After project is selected, wait for env combobox and select first env (e.g. "staging" or index 0). */
export async function selectFirstEnv(page: Page): Promise<void> {
  const envSelect = page.getByRole("combobox").nth(1);
  await envSelect.waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
  await envSelect.locator("option").first().waitFor({ state: "attached", timeout: 8000 }).catch(() => {});
  const opts = await envSelect.locator("option").allTextContents();
  const stagingIdx = opts.findIndex((t) => /staging/i.test(t));
  if (stagingIdx >= 0) {
    await envSelect.selectOption({ index: stagingIdx });
  } else if (opts.length > 0) {
    await envSelect.selectOption({ index: 0 });
  }
}
