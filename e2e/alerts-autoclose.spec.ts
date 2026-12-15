import { expect, test } from "@playwright/test";

// Alerts close by themselves (Dec 15, Oliver: "It should automatically close by itself"). 8 s on screen, then they
// slide out; a mouse or finger on the alert holds it. Same rule for Ready to pay, Client checked in and tech New
// booking (src/lib/autoClose.ts). Here: the tech phone's New booking alert.
test("an alert leaves by itself after 8 s and waits while the mouse is on it", async ({ page, isMobile }) => {
  test.skip(isMobile, "hover = mouse only; the timer itself is the same on phones");
  const d = new Date(); d.setHours(8, 0, 0, 0);
  await page.clock.install({ time: d });
  await page.goto("/t");
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("nailpos.techSeen.")))).toBe(true);
  await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("nailpos.techSeen."))!; localStorage.setItem(k, "{}"); });
  await page.reload();
  const news = page.getByTestId("tech-news");
  await expect(news).toContainText("New booking:");

  // Mouse on it: stays past 8 s.
  await news.hover();
  await page.clock.runFor(9000);
  await expect(news).toBeVisible();
  // Mouse off: the rest of the 8 s, then gone.
  await page.mouse.move(5, 5);
  await page.clock.runFor(8100);
  await expect(news).toHaveCount(0);
});
