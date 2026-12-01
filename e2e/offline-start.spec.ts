import { expect, test, type Page } from "@playwright/test";

// Offline start (public/sw.js): once a device has opened PolishOS online, the app OPENS with no internet:
// main screens reload from the device, a brand-new ticket opens, and a never-seen screen gets the plain offline page.
test.use({ serviceWorkers: "allow" });

async function ready(page: Page) {
  await page.goto("/checkout");
  // Wait for the worker to run this page and finish keeping the main screens.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
  });
  await expect.poll(async () => page.evaluate(async () => {
    const c = await caches.open("polishos-pages-v1");
    const keys = (await c.keys()).map((k) => new URL(k.url).pathname);
    return ["/today", "/calendar", "/clients", "/checkout/sw-template-0"].every((p) => keys.includes(p));
  }), { timeout: 30_000 }).toBe(true);
}

test("the app opens with no internet: reload, other screens, a new ticket", async ({ page, context }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await ready(page);

  await context.setOffline(true);
  // reload the screen you're on
  await page.reload();
  await expect(page.getByTestId("new-ticket").first()).toBeVisible();
  // open other main screens straight from the address bar (full page loads, no internet)
  await page.goto("/calendar");
  await expect(page.locator(".app")).toBeVisible();
  await page.goto("/clients");
  await expect(page.locator(".app")).toBeVisible();
  // a brand-new ticket opens and takes a service with no internet
  await page.goto("/checkout");
  await page.getByTestId("new-ticket").first().click();
  await expect(page).toHaveURL(/\/checkout\/[A-Za-z0-9_-]+$/);
  await expect(page.getByTestId("add-service")).toBeVisible();
  await page.getByTestId("add-service").click();
  await page.getByLabel("Search services").fill("gel color man");
  await page.getByRole("button", { name: /Gel color manicure/ }).click();
  await page.getByTestId("pick-Kim").click();
  await expect(page.getByTestId("line")).toHaveCount(1);
  // ... and survives a reload offline
  await page.reload();
  await expect(page.getByTestId("line")).toHaveCount(1);
  expect(page.url()).not.toContain("sw-template");

  // a screen never opened on this device = plain offline page, not the browser's dinosaur
  await page.goto("/kiosk");
  await expect(page.getByTestId("offline-page")).toBeVisible();
  await expect(page.getByText("No internet")).toBeVisible();

  await context.setOffline(false);
  await page.goto("/checkout");
  await expect(page.getByTestId("new-ticket").first()).toBeVisible();
  expect(errors).toEqual([]);
});
