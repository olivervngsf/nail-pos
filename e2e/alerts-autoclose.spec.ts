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
  // In the Bell from the start, not only after it leaves.
  await expect(page.getByTestId("bell-count")).toBeVisible();

  // Mouse on it: stays past 8 s.
  await news.hover();
  await page.clock.runFor(9000);
  await expect(news).toBeVisible();
  // Mouse off: the rest of the 8 s, then gone.
  await page.mouse.move(5, 5);
  await page.clock.runFor(8100);
  await expect(news).toHaveCount(0);

  // Still in the Bell after it left: Earlier, and opening the Bell clears the count.
  const bell = page.getByTestId("alerts");
  await expect(page.getByTestId("bell-count")).toBeVisible();
  await bell.click();
  await expect(page.getByTestId("bell-pop")).toContainText("Earlier");
  await expect(page.getByTestId("bell-item").first()).toContainText("New booking:");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("bell-count")).toHaveCount(0);
});

// Small toasts (Dec 16, Oliver "build"): one kit Toast closes itself after 4 s (6 s when it has an Undo); no screen
// keeps its own timer. Mouse on it holds it.
test("a toast leaves by itself after 4 s", async ({ page }) => {
  await page.clock.install({ time: new Date() });
  await page.goto("/kit");
  await page.getByRole("button", { name: "Show toast" }).click();
  const toast = page.locator(".toast");
  await expect(toast).toBeVisible();
  await page.clock.runFor(3000);
  await expect(toast).toBeVisible();
  await page.clock.runFor(1200);
  await expect(toast).toHaveCount(0);
});
