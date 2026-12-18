import { test, expect } from "@playwright/test";

// Today checklist (onboarding part 3) = the kit sample (Today itself can't open in the test copy).
// Sample salon: 2 of 10 done, team 3 of 5 joined, next step = team; one main button; no sideways scroll.
for (const [name, width, height] of [["phone", 390, 844], ["tablet", 820, 1180], ["desktop", 1280, 860]] as const) {
  test(`setup checklist on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/kit");
    const list = page.getByTestId("kit-checklist").getByTestId("setup-checklist");
    await list.scrollIntoViewIfNeeded();
    await expect(list.getByTestId("checklist-count")).toHaveText("2 of 10 done");
    await expect(list.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
    await expect(list.getByTestId("checklist-next")).toHaveText("Get your team to join");
    await expect(list.getByTestId("checklist-next")).toHaveAttribute("href", "/settings/team");
    await expect(list.getByTestId("check-team")).toContainText("3 of 5 joined");
    await expect(list.getByTestId("check-printer")).toContainText("Optional");
    await expect(list.getByTestId("check-close")).toHaveAttribute("href", "/close-day");
    await expect(list.locator(".btn.primary")).toHaveCount(1);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(sideways).toBe(false);
  });
}
