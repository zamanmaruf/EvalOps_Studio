import { test, expect } from "@playwright/test";
import { DEMO_EMAIL, DEMO_PASSWORD, loginAsDemo } from "./helpers";

test.describe("Auth", () => {
  test("login with demo credentials redirects to dashboard", async ({ page }) => {
    await page.goto("/app/login");
    await expect(page.getByRole("heading", { name: /sign in to evalops studio/i })).toBeVisible();

    await page.getByLabel(/email/i).fill(DEMO_EMAIL);
    await page.getByLabel(/password/i).fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/app\/?$/);
    await expect(page.getByText(/dashboard/i).first()).toBeVisible();
  });

  test("logout redirects to login", async ({ page }) => {
    await loginAsDemo(page);
    await page.getByRole("button", { name: /logout/i }).click();
    await expect(page).toHaveURL(/\/app\/login/);
    await expect(page.getByLabel(/email/i)).toBeVisible();
  });
});
