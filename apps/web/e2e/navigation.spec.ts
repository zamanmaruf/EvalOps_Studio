import { test, expect } from "@playwright/test";
import { loginAsDemo } from "./helpers";

const SIDEBAR_LINKS: { name: string; heading: string | RegExp }[] = [
  { name: "Dashboard", heading: /dashboard/i },
  { name: "Traces", heading: /traces/i },
  { name: "Datasets", heading: /datasets/i },
  { name: "Suites", heading: /suites/i },
  { name: "Eval Runs", heading: /eval runs/i },
  { name: "Diff", heading: /diffs/i },
  { name: "Replay", heading: /replays/i },
  { name: "Red-team", heading: /red-team/i },
  { name: "Settings", heading: /settings/i },
];

test.describe("Navigation", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsDemo(page);
  });

  for (const { name, heading } of SIDEBAR_LINKS) {
    test(`sidebar "${name}" opens page with ${String(heading)}`, async ({ page }) => {
      await page.getByRole("link", { name }).click();
      await expect(page.getByRole("heading", { name: heading })).toBeVisible({ timeout: 10000 });
      await expect(page.getByText(/application error|something went wrong/i)).not.toBeVisible();
    });
  }
});
