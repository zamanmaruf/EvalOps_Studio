import { defineConfig, devices } from "@playwright/test";

/**
 * E2E tests run against the full stack (Docker Compose: web :3000, API :8000).
 * Prerequisites: `make dev` (or compose up), `make seed`.
 * Run: `pnpm test:e2e` or `make e2e`.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/globalSetup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
