import { expect, test } from "@playwright/test";

// Settings → Service menu redesign (Nov 29, design A): edit stays inside the Settings window on every size.
// Computer = list + panel side by side; tablet + phone = the service is its own page (‹ Service menu), no drawer.
for (const [name, w, h, split] of [["phone", 390, 844, false], ["tablet", 820, 1100, false], ["desktop", 1280, 860, true]] as const) {
  test(`service menu on ${name}: one chip row, codes, change a service in the window`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/settings/menu");
    const chips = page.getByTestId("menu-chips");
    await expect(chips).toBeVisible();
    // One clean row: every chip on the same line.
    const tops = await chips.locator(".chip").evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().top)))]);
    expect(tops.length).toBe(1);
    await expect(page.getByTestId("menu-code").first()).toHaveText(/^[A-Z]+1$/);
    // No sideways page scroll.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.locator(".drawer")).toHaveCount(0);

    const row = page.getByTestId("menu-row").nth(1);
    const svc = (await row.locator("b").first().textContent()) ?? "";
    await row.click();
    await expect(page.locator(".drawer")).toHaveCount(0);
    await expect(page.getByTestId("ms-name")).toHaveValue(svc);
    await expect(page.getByTestId("menu-save")).toBeDisabled();
    if (split) await expect(page.getByTestId("menu-row").first()).toBeVisible();
    else { await expect(page.getByTestId("menu-row")).toHaveCount(0); await expect(page.getByTestId("menu-back")).toBeVisible(); }
    await page.getByRole("button", { name: "One dollar more" }).click();
    await page.getByRole("button", { name: "5 minutes more" }).click();
    await page.getByTestId("menu-save").click();
    await expect(page.getByTestId("menu-row").filter({ hasText: svc })).toBeVisible();
    // Search finds a shortcut code.
    const code = (await page.getByTestId("menu-code").first().textContent()) ?? "";
    await page.getByTestId("menu-find").fill(code);
    await expect(page.getByTestId("menu-row")).toHaveCount(1);
  });
}
