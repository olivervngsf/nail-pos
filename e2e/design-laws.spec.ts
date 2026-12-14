import { test, expect } from "@playwright/test";

// Design laws (DESIGN.md § UX laws): checkout shows where you are, and today's booked clients are one tap.
test("checkout: steps in the bar + today's clients as chips", async ({ page }) => {
  await page.goto("/checkout");
  await page.getByTestId("new-ticket").first().click();
  const steps = page.getByTestId("ck-steps");
  await expect(steps.locator('[aria-current="step"]')).toContainText("Services");
  // pick a booked client instead of typing
  const chip = page.getByTestId("client-chip").first();
  await expect(chip).toBeVisible();
  const name = (await chip.innerText()).split("\n")[0].trim();
  await chip.click();
  await expect(page.getByTestId("client-name")).toHaveText(name);
  await expect(page.getByTestId("today-clients")).toHaveCount(0);
  await page.getByTestId("add-service").click();
  await page.getByRole("button", { name: /Gel color manicure/ }).click();
  await page.getByTestId("pick-Kim").click();
  await page.getByTestId("charge").click();
  await expect(steps.locator('[aria-current="step"]')).toContainText("Pay");
});

// Pareto: the tech's own most-added services sit on top of the slip page, one tap.
test("tech slip: my usual services on top after I add one", async ({ page }) => {
  await page.goto("/t/ticket/demo-ticket");
  await expect(page.getByTestId("usual")).toHaveCount(0);
  await page.getByTestId("add-Gel color manicure").click();
  await expect(page.getByTestId("usual")).toContainText("Gel color manicure");
  await page.getByTestId("usual-Gel color manicure").click();
  // Same service twice asks first, then shows as one row ×2.
  await page.getByTestId("dup-yes").click();
  await expect(page.getByTestId("my-lines")).toContainText("Gel color manicure ×2");
});

// Default effect + Von Restorff: the salon's usual pay way gets a ring after 3 picks; Zeigarnik: open tickets badge.
test("checkout: usual pay method ringed + open tickets count on the menu", async ({ page }) => {
  await page.goto("/checkout");
  await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith("nailpos.payPick."));
    localStorage.setItem(k ?? "nailpos.payPick.00000000-0000-4000-8000-00000000de00", JSON.stringify({ cash: 3 }));
  });
  await page.getByTestId("new-ticket").first().click();
  await page.getByTestId("add-service").click();
  await page.getByRole("button", { name: /Gel color manicure/ }).click();
  await page.getByTestId("pick-Kim").click();
  await page.getByTestId("charge").click();
  await expect(page.getByTestId("pay-cash")).toHaveAttribute("data-usual", "true");
  await expect(page.getByTestId("pay-cash")).toContainText("Most used here");
  await page.goto("/checkout");
  await expect(page.getByTestId("open-badge").first()).toHaveText(/\d/);
});
