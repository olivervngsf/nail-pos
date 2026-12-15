import { test, expect } from "@playwright/test";

// Design kit · List rows board (Dec 15): every row variant next to the one shared ListRow.
test("list rows board: pairs, look switch, meta under the title, no sideways scroll", async ({ page }) => {
  await page.goto("/kit/rows");
  await expect(page.getByTestId("kr-summary")).toBeVisible();
  expect(await page.getByTestId("kr-pair").count()).toBeGreaterThanOrEqual(8);
  await page.locator(".kr-pick .seg button", { hasText: "B · Inset" }).click();
  await expect(page.getByTestId("kr-look-note")).toContainText("iPhone");
  await expect(page.locator(".lr-inset").first()).toBeVisible();
  // the grey line starts where the name starts, never under the photo
  const row = page.locator(".lr.has-lead").first();
  const t = await row.locator(".lr-t").boundingBox();
  const m = await row.locator(".lr-m").boundingBox();
  expect(Math.abs((t?.x ?? 0) - (m?.x ?? 1))).toBeLessThan(1);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
});
