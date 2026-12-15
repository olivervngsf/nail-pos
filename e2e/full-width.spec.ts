import { test, expect } from "@playwright/test";

// Big screens (Oliver, Dec 1): desk + admin pages fill the whole width beside the left menu.
// No max-width cap on a page's main column, so no empty band on the right.
const WIDE = ["/checkout", "/numbers", "/gift-cards", "/clients", "/payouts", "/close-day", "/calendar", "/admin", "/admin/salons"];

test.use({ viewport: { width: 2560, height: 1300 } });
test.skip(({ isMobile }) => isMobile, "big screens only");

for (const path of WIDE) {
  test(`full width at 2560px: ${path}`, async ({ page }) => {
    await page.goto(path);
    const main = page.locator("main").first();
    await expect(main).toBeVisible();
    const gap = await main.evaluate((el) => innerWidth - el.getBoundingClientRect().right);
    expect(gap, "empty band on the right").toBeLessThan(40);
  });
}
