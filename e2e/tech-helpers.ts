import { expect, type Page } from "@playwright/test";

/** Save Kim's sample day on this device (any tech change does) by canceling one booking from My calendar. */
export async function cancelFromCalendar(page: Page, name: RegExp) {
  await page.goto("/t/schedule");
  await page.getByRole("button", { name }).click();
  await page.getByTestId("sched-cancel").click();
  await page.getByTestId("sb-cancel-yes").click();
  await expect(page).toHaveURL(/\/t\/schedule/);
  await expect(page.getByText(/^Canceled /)).toBeVisible();
}

/** Kim's sample day is built around "today". Pin the page clock to 3 PM so a test never runs across midnight
 *  (main went red at 00:00 UTC on Dec 15: "5 h ago" landed on yesterday and the next client grew a 2nd dark Start). */
export async function pinDay(page: Page, hour = 15) {
  const at = new Date(); at.setHours(hour, 0, 0, 0);
  await page.clock.setFixedTime(at);
}
