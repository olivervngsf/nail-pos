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
