import { expect, test, type Page } from "@playwright/test";

// Paid screen next step (Dec 15, Oliver: "after paying I got stuck"): DESIGN.md F2 + F3.
// The dark button = Back to where the desk came from (Calendar on the same day); New ticket stays one tap away.
async function payCash(page: Page) {
  await page.getByTestId("add-service").click();
  await page.getByRole("button", { name: /Gel color manicure/ }).first().click();
  await page.getByTestId("pick-Kim").click();
  await page.getByTestId("charge").click();
  await page.getByTestId("pay-cash").click();
  await page.getByRole("button", { name: "$50", exact: true }).click();
  await page.getByTestId("cash-received").click();
  await expect(page.getByTestId("paid-total")).toBeVisible();
}

test("paid from the calendar: Back to Calendar on the same day; New ticket keeps the way back", async ({ page }) => {
  const cal = "/calendar?view=day&d=2026-12-15";
  await page.goto(`/checkout?new=1&from=${encodeURIComponent(cal)}`);
  await expect(page.getByTestId("tk-desk-back")).toHaveText("‹ Calendar");
  await payCash(page);
  await expect(page.getByTestId("done-back")).toHaveText("Back to Calendar");
  await expect(page.getByTestId("tk-desk-back")).toHaveText("‹ Calendar");
  // New ticket (plain) → the next paid ticket still goes back to the calendar
  await page.getByTestId("new-ticket").click();
  await expect(page.getByTestId("tk-desk-back")).toHaveText("‹ Calendar");
  await payCash(page);
  await page.getByTestId("done-back").click();
  await expect(page).toHaveURL(/\/calendar\?view=day&d=2026-12-15$/);
});

test("paid from Checkout (no origin): Back to Checkout", async ({ page }) => {
  await page.goto("/checkout");
  await page.getByTestId("new-ticket").click();
  await payCash(page);
  await expect(page.getByTestId("done-back")).toHaveText("Back to Checkout");
  await page.getByTestId("done-back").click();
  await expect(page).toHaveURL(/\/checkout$/);
});

