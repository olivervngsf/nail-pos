import { expect, test } from "@playwright/test";
import { pinDay } from "./tech-helpers";

// Tech phone plan PR 5 (Dec 14, Oliver): My earnings for ANY dates (‹ › + picker with quick picks), plain dates
// (never 2026-12-14), tickets grouped by day, Print is a quiet button at the bottom (not the dark main button).

test.beforeEach(async ({ page }) => pinDay(page));

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

test("my earnings: any dates, plain dates, quiet print", async ({ page }) => {
  const today = new Date(); today.setHours(15, 0, 0, 0);
  const yest = new Date(today); yest.setDate(yest.getDate() - 1);
  await page.goto("/t/earnings");
  const range = page.getByTestId("earn-range");
  await expect(range).toHaveAttribute("data-from", iso(today));
  await expect(page.getByTestId("slip-total")).toContainText("$");
  await expect(page.locator("body")).not.toContainText(/\d{4}-\d{2}-\d{2}/);
  await expect(page.getByTestId("earn-next")).toBeDisabled();
  await expect(page.getByTestId("earn-day")).toHaveCount(1);
  await expect(page.locator(".te-dh")).toHaveCount(0);
  await expect(page.getByTestId("tech-print")).toBeVisible();
  await expect(page.getByTestId("tech-print")).not.toHaveClass(/primary/);

  // ‹ = the day before, › comes back.
  await page.getByTestId("earn-prev").click();
  await expect(range).toHaveAttribute("data-from", iso(yest));
  await page.getByTestId("earn-next").click();
  await expect(range).toHaveAttribute("data-from", iso(today));

  // Quick pick inside the picker: Last week = 7 days, tickets grouped under plain day heads.
  await range.click();
  await page.getByTestId("dp-preset-last").click();
  await expect(range).not.toHaveAttribute("data-from", iso(today));
  await expect(page.getByTestId("earn-day")).toHaveCount(6); // test copy: 6 days of work in the week
  await expect(page.locator(".te-dh").first()).toHaveText(/^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}$/);
  await expect(page.locator("body")).not.toContainText(/\d{4}-\d{2}-\d{2}/);
  // ‹ on a week steps a whole week back.
  const from = await range.getAttribute("data-from");
  await page.getByTestId("earn-prev").click();
  const back = new Date(`${from}T12:00:00`); back.setDate(back.getDate() - 7);
  await expect(range).toHaveAttribute("data-from", iso(back));
});

// Dec 15 (Oliver): tap a ticket on Earnings = see it, change nothing. "· tip $8.00" stays on one line.
test("earnings ticket opens read-only and comes back to Earnings", async ({ page }) => {
  await page.goto("/t/earnings");
  const row = page.getByTestId("earn-ticket").first();
  await expect(row).toBeVisible();
  const tip = row.locator(".te-tip");
  if (await tip.count()) expect(await tip.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe("nowrap");
  const num = (await row.locator(".te-when b").textContent())!.replace("#", "");
  await row.click();
  await expect(page).toHaveURL(/\/t\/ticket\/.+from=earn/);
  await expect(page.getByTestId("slip-closed")).toBeVisible();
  await expect(page.locator("body")).toContainText(`#${num}`);
  await expect(page.getByTestId("tk-bar")).toHaveCount(0);
  await expect(page.getByTestId("time-more")).toHaveCount(0);
  await expect(page.getByTestId("tk-rebook")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
  await expect(page.getByTestId("tk-back")).toHaveText("‹ Earnings");
  await page.getByTestId("tk-back").click();
  await expect(page).toHaveURL(/\/t\/earnings/);
});
