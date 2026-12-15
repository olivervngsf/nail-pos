import { expect, test } from "@playwright/test";

// DESIGN.md Practical rules (Dec 14): T5 Cancel booking sits apart + asks first, T8 no ALL CAPS labels.
test("T5: cancel booking asks first and Keep it leaves the booking", async ({ page }) => {
  await page.goto("/calendar");
  const blocks = page.locator('[data-testid="cal-block"]:not([data-name="__break"])');
  await expect(blocks.first()).toBeVisible();
  const n = await blocks.count();
  let found = false;
  for (let i = 0; i < n && !found; i++) {
    await blocks.nth(i).click();
    if (await page.getByTestId("cancel-appt").isVisible().catch(() => false)) { found = true; break; }
    await page.keyboard.press("Escape");
  }
  expect(found).toBe(true);
  // Not in the same row as Confirm / No-show
  await expect(page.locator(".ad-row [data-testid=cancel-appt]")).toHaveCount(0);
  await page.getByTestId("cancel-appt").click();
  await expect(page.getByTestId("cancel-ask")).toContainText("booking?");
  await page.getByTestId("cancel-keep").click();
  await expect(page.getByTestId("cancel-ask")).toHaveCount(0);
  await expect(page.getByTestId("cancel-appt")).toBeVisible();
});

test("T8: labels are sentence case (no uppercase transform)", async ({ page }) => {
  for (const url of ["/calendar", "/close-day", "/settings/roles"]) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    const upper = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((el) => getComputedStyle(el).textTransform === "uppercase" && (el.textContent ?? "").trim()).map((el) => el.className).slice(0, 5));
    expect(upper, url).toEqual([]);
  }
});

test("T19: empty states carry one button", async ({ page }) => {
  await page.goto("/gift-cards");
  await page.getByRole("textbox", { name: "Last 4, phone or name" }).fill("zzzz-no-such-card");
  await expect(page.getByTestId("gift-empty")).toBeVisible();
  await page.getByTestId("gift-empty").getByRole("button").click();
  await expect(page.getByTestId("gift-empty")).toHaveCount(0);
});
