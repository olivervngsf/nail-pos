import { expect, test } from "@playwright/test";

// Activity (Dec 15, Oliver picked C: "an activities tab like alerts… any action, all in one place").
// Test copy = sample list on the device; real logins read `my_activity` from the server.
test("desk Activity: menu item with a new count, filters, opening it clears the count", async ({ page }) => {
  await page.goto("/checkout");
  const link = page.locator(".rail a[href='/activity']");
  await expect(link).toBeVisible();
  await expect(link.getByTestId("activity-badge")).toHaveText("7");
  await link.click();
  await expect(page.getByTestId("activity-page")).toBeVisible();
  await expect(page.getByTestId("feed-row")).toHaveCount(7);
  await expect(page.getByTestId("feed-row").first()).toContainText("Kim finished Trang");
  await page.getByTestId("feed-needs").click();
  await expect(page.getByTestId("feed-row").first()).toHaveAttribute("href", /\/checkout\/demo-t12\?pay=1/);
  await page.getByTestId("feed-money").click();
  await expect(page.getByTestId("feed-row")).toHaveCount(1);
  // Seen after a moment: the menu count goes away.
  await expect(link.getByTestId("activity-badge")).toHaveCount(0, { timeout: 5000 });
});

test("tech Activity tab: own things only, no owner alerts", async ({ page }) => {
  await page.goto("/t");
  await page.getByTestId("tab-activity").click();
  await expect(page.getByTestId("activity-page")).toBeVisible();
  await expect(page.getByTestId("feed-system")).toHaveCount(0);
  await expect(page.getByTestId("feed-row")).toHaveCount(5);
  await expect(page.getByTestId("feed-row").first()).toHaveAttribute("href", /\/t\/schedule\?open=/);
});
