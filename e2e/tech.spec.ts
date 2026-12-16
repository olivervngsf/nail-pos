import { expect, test } from "@playwright/test";

test("tech app: home, my schedule (day, week, details), earnings, me (language) with bottom tabs", async ({ page }) => {
  await page.goto("/t");
  await expect(page.getByText("Hi Kim")).toBeVisible();
  await expect(page.getByTestId("today-total")).toContainText("$");
  await page.getByTestId("clock").click();
  await expect(page.getByTestId("clock-state")).toContainText("Out at");

  await page.getByTestId("tab-schedule").click();
  await expect(page).toHaveURL(/\/t\/schedule/);
  const appts = page.getByTestId("my-appt");
  await expect(appts.first()).toBeVisible();
  // My calendar (PR 3): desk-look blocks, a quiet now line, free slots with + Book, no swipe hint.
  await expect(page.getByTestId("now-line")).toHaveCount(1);
  await expect(page.getByTestId("day-title")).toContainText("Today");
  await expect(page.getByText("Swipe left or right")).toHaveCount(0);
  await expect(page.getByTestId("tab-book")).toHaveCount(0);
  await expect(page.getByTestId("tab-schedule")).toContainText("Calendar");
  // Next day and back (same as a swipe), then the list is today again.
  await page.getByRole("button", { name: "After", exact: true }).click();
  await expect(page.getByTestId("day-title")).not.toContainText("Today");
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(page.getByTestId("day-title")).toContainText("Today");
  await appts.first().click();
  await expect(page.getByTestId("appt-detail")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).last().click();
  await page.getByRole("button", { name: "Week" }).click();
  await expect(page.getByTestId("my-week")).toBeVisible();

  await page.getByTestId("tab-earnings").click();
  await expect(page.getByTestId("slip-total")).toContainText("$");
  await expect(page.getByTestId("tech-print")).toBeVisible();

  await page.getByTestId("tab-me").click();
  await page.getByRole("button", { name: "Tiếng Việt" }).click();
  await expect(page.getByTestId("tab-home")).toContainText("Trang chủ");
  await page.getByRole("button", { name: "English" }).click();

  await page.getByTestId("tab-schedule").click();
  await page.getByTestId("cal-book").click();
  await expect(page.getByTestId("bk-stepper")).toBeVisible();
  await expect(page.getByTestId("tab-schedule")).toHaveAttribute("aria-current", "page");
});

test("tabs switch at once: each tab shows its page without a blank wait (Oliver, Dec 16)", async ({ page }) => {
  await page.goto("/t");
  await expect(page.locator(".pbody.in")).toBeVisible();
  for (const k of ["schedule", "activity", "earnings", "me", "home"]) {
    await page.getByTestId(`tab-${k}`).click();
    await expect(page.locator(`[data-testid=tab-${k}].on`)).toBeVisible();
    await expect(page.locator(".pbody.in")).toBeVisible();
  }
  const times = await page.evaluate(() => (window as unknown as { __tabMs?: { ms: number }[] }).__tabMs ?? []);
  expect(times.length).toBe(5);
  for (const t of times) expect(t.ms).toBeLessThan(1000);
});
