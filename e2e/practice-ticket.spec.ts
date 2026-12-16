import { test, expect } from "@playwright/test";

// Onboarding part 5: "You're open" card → practice $1 cash ticket (this device only) → Practice done → back to Today.
// The practice ticket never shows on the Checkout list and is gone after leaving. Phone, tablet, desktop; EN + VI.
for (const [name, width, height] of [["phone", 390, 844], ["tablet", 820, 1180], ["desktop", 1280, 860]] as const) {
  test(`practice ticket on ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height });
    await page.goto("/kit");
    const card = page.getByTestId("kit-checklist").getByTestId("open-card");
    await card.scrollIntoViewIfNeeded();
    await expect(card).toContainText("Lotus Nails is open");
    await expect(page.getByTestId("kit-checklist").locator(".btn.primary")).toHaveCount(1); // P4: the card owns the dark button
    await expect(card.getByTestId("practice-start")).toHaveAttribute("href", "/checkout?practice=1&from=%2Ftoday");

    await page.goto("/checkout?practice=1&from=%2Ftoday");
    await expect(page).toHaveURL(/\/checkout\/[^?]+\?/);
    await expect(page.getByTestId("practice-banner")).toContainText("Nothing goes to sales");
    await expect(page.getByTestId("pay-amount")).toHaveText("$1.00");
    await expect(page.getByTestId("practice-pay").getByTestId("pay-cash")).toBeVisible();
    await expect(page.getByTestId("pay-link")).toHaveCount(0);
    await page.getByTestId("pay-cash").click();
    await page.getByRole("button", { name: "5", exact: true }).click();
    await page.getByTestId("cash-received").click();

    const done = page.getByTestId("practice-done");
    await expect(done).toContainText("Practice done");
    await expect(page.getByTestId("give-change")).toContainText("$4.00");
    await expect(page.getByTestId("refund")).toHaveCount(0);
    await expect(done.locator(".btn.primary")).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem("nailpos.practiceDone.demo") ?? Object.keys(localStorage).find((k) => k.startsWith("nailpos.practiceDone.")))).toBeTruthy();
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(sideways).toBe(false);
    await page.getByTestId("practice-back").click();
    await expect(page).not.toHaveURL(/\/checkout/);

    // Nothing left behind: no practice ticket on this device, none on the Checkout list.
    const left = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("nailpos.tickets.v1") || "{}") as Record<string, { practice?: boolean }>).filter((t) => t.practice).length);
    expect(left).toBe(0);
    expect(errors).toEqual([]);
  });
}

test("practice ticket in Vietnamese", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nailpos.lang", "vi"));
  await page.goto("/checkout?practice=1&from=%2Ftoday");
  await expect(page.getByTestId("practice-banner")).toContainText("Phiếu thử");
});
