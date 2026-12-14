import { expect, test } from "@playwright/test";

// Tech phone news (Dec 14): a booking this phone hasn't seen yet → one toast with Open → My schedule.
test("tech phone tells about a new booking", async ({ page }) => {
  const d = new Date(); d.setHours(8, 0, 0, 0);
  await page.clock.setFixedTime(d);
  await page.goto("/t");
  // First look on this phone: no toast, what it saw is saved.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("nailpos.techSeen.")))).toBe(true);
  await expect(page.getByTestId("tech-news")).toHaveCount(0);
  // Pretend the phone saw nothing: every upcoming booking is new.
  await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("nailpos.techSeen."))!; localStorage.setItem(k, "{}"); });
  await page.reload();
  const news = page.getByTestId("tech-news");
  await expect(news).toContainText("New booking:");
  await news.getByRole("button", { name: "Open" }).click();
  await expect(page).toHaveURL(/\/t\/schedule/);
});
