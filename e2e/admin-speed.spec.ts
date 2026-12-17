import { expect, test } from "@playwright/test";

// Founder Admin → Speed (test version = sample numbers): Live + Load tests, any dates, nothing scrolls sideways.
test("speed dashboard: live, any dates, load tests", async ({ page }) => {
  await page.goto("/admin/speed");
  await expect(page.getByTestId("speed-live")).toBeVisible();
  await expect(page.getByTestId("capacity-used")).toContainText("12%");
  await expect(page.getByTestId("db-health")).toContainText("Micro compute");
  await expect(page.getByTestId("db-disk")).toContainText("of 8 GB");
  await expect(page.getByText("Owner Numbers").first()).toBeVisible();
  await page.getByRole("button", { name: "Any dates" }).click();
  await expect(page.getByTestId("speed-range")).toBeVisible();
  await page.getByRole("button", { name: "Load tests" }).click();
  await expect(page.getByTestId("speed-tests")).toContainText("Run 1");
  const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(w).toBeLessThanOrEqual(0);
});
