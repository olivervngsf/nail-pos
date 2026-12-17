import { expect, test } from "@playwright/test";
import { pinDay } from "./tech-helpers";

// Tech Home · Later today (Dec 17, Oliver): the rest of my day under the next client, free time between, money last.
test("tech home: later today list, free time to book, details, money under the list", async ({ page }) => {
  await pinDay(page, 10);
  await page.goto("/t");
  await expect(page.getByTestId("next-client")).toBeVisible();
  const later = page.getByTestId("later-today");
  await expect(later).toBeVisible();
  await expect(later.getByText("Later today")).toBeVisible();
  await expect(page.getByTestId("later-count")).toHaveText(/^\(\d+\)$/);
  const rows = page.getByTestId("later-appt");
  expect(await rows.count()).toBeGreaterThan(0);
  expect(await rows.count()).toBeLessThanOrEqual(3);
  // Free time opens the Book steps at that time and comes back to Home.
  const gap = page.getByTestId("later-gap").first();
  await expect(gap).toContainText("Free");
  await expect(gap).toHaveAttribute("href", /\/t\/book\?d=\d{4}-\d{2}-\d{2}&m=\d+&from=home/);
  // Money sits below my schedule.
  const lb = await later.boundingBox(), mb = await page.getByTestId("today-total").boundingBox();
  expect(mb!.y).toBeGreaterThan(lb!.y + lb!.height - 1);
  // Only one dark button on the page = Start on the hero.
  await expect(later.locator(".btn.primary")).toHaveCount(0);
  await rows.first().click();
  await expect(page.getByTestId("appt-detail")).toBeVisible();
});

test("tech home: no more bookings = says so + Take a walk-in", async ({ page }) => {
  await pinDay(page, 18);
  await page.goto("/t");
  await expect(page.getByTestId("no-more")).toContainText("No more bookings today");
  await expect(page.getByTestId("later-today")).toHaveCount(0);
  await expect(page.getByTestId("take-walkin")).toHaveAttribute("href", /\/t\/book\?d=.*&from=home/);
});

// Today's tickets on Home (Dec 17, Oliver): last 3, newest first, tap = the ticket; one button to Earnings for the rest.
test("tech home: today's tickets + Earnings button", async ({ page }) => {
  await pinDay(page, 18);
  await page.goto("/t");
  const card = page.getByTestId("today-money");
  await expect(card).toBeVisible();
  await expect(card.getByTestId("today-count")).toHaveText(/^\(\d+\)$/);
  const rows = card.getByTestId("today-ticket");
  const n = await rows.count();
  expect(n).toBeLessThanOrEqual(3);
  if (n > 0) {
    await expect(card).toContainText("Your pay");
    await expect(card).not.toContainText("card $"); // card/cash detail lives in Earnings
    await expect(card.getByTestId("today-earnings")).toHaveAttribute("href", "/t/earnings");
    await card.getByTestId("today-earnings").click();
    await expect(page).toHaveURL(/\/t\/earnings/);
  }
});
