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
