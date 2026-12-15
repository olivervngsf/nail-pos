import { expect, test } from "@playwright/test";
import { cancelFromCalendar, pinDay } from "./tech-helpers";

// Tech phone plan PR 3 (Dec 14, Oliver): My calendar = the desk calendar for one tech. Same block looks as the salon
// iPad, free time as a dashed slot with + Book (that time is picked on the Book steps), quiet now line, no Book tab.

test.beforeEach(async ({ page }) => pinDay(page));

test("my calendar: desk block looks, in chair light, + Book in the bar", async ({ page }) => {
  await cancelFromCalendar(page, /Mai Pham/);
  await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem("nailpos.appts.v1") || "{}");
    const a = c["demo-appt-6"], start = new Date(Date.now() - 10 * 60000);
    c["demo-appt-6"] = { ...a, start: start.toISOString(), end: new Date(start.getTime() + 45 * 60000).toISOString(), status: "arrived", arrivedAt: start.toISOString(), ticketId: "tk-rosa", ticketStatus: "open" };
    localStorage.setItem("nailpos.appts.v1", JSON.stringify(c));
  });
  await page.reload();
  const rosa = page.getByTestId("my-appt").filter({ hasText: "Rosa Diaz" });
  await expect(rosa).toHaveAttribute("data-kind", "chair");
  await expect(rosa.getByTestId("trace-chair")).toHaveCount(1);
  await expect(page.getByTestId("my-appt").filter({ hasText: "Lan Tran" })).toHaveAttribute("data-kind", "conf");
  await expect(page.getByTestId("now-line")).toHaveCount(1);
  await expect(page.getByTestId("cal-book")).toBeVisible();
  // resting "Saved" pill is gone from the tech phone bar
  await expect(page.locator('.pbar [data-testid="sync-pill"][data-state="online"]')).toBeHidden();
});

test("tap a free slot → book that time", async ({ page }) => {
  await page.goto("/t/schedule");
  await page.getByRole("button", { name: "After", exact: true }).click(); // tomorrow: a whole free day
  const free = page.getByTestId("free-gap").first();
  await expect(free).toContainText("+ Book");
  await free.click();
  await expect(page).toHaveURL(/\/t\/book\?d=\d{4}-\d{2}-\d{2}&m=540/);
  await page.getByTestId("sb-regular").first().click();
  await page.getByTestId("sb-svc").first().click();
  await page.getByTestId("sb-next").click();
  await expect(page.locator(".bw-slot.on")).toHaveText("9:00 AM");
  await page.getByTestId("sb-next").click();
  await page.getByTestId("sb-book").click();
  await page.getByTestId("sb-finish").click();
  await expect(page).toHaveURL(/\/t\/schedule\?d=/);
  await expect(page.getByText(/^Booked /)).toBeVisible();
  await expect(page.getByTestId("my-appt")).toHaveCount(1);
});
