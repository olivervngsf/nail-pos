import { expect, test } from "@playwright/test";

// Clickable looks clickable (Dec 14): every action in the client panel is a kit button with a shape at rest,
// no repeated "CLIENT" eyebrow, no empty "()" in the texts line, a mouse click on a row never leaves a focus ring.
test("clients panel: real buttons, no eyebrow, no focus ring on click", async ({ page }) => {
  const phone = test.info().project.name === "phone";
  await page.goto("/clients");
  const row = page.getByTestId("client-row").first();
  await row.click();
  const panel = page.getByTestId("client-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator(".cpx-who .eyebrow")).toHaveCount(0);
  await expect(panel).not.toContainText("()");
  for (const id of ["phone-show", "care-note", "open-full", "panel-prev", "panel-next"]) {
    const el = panel.getByTestId(id);
    await expect(el).toHaveClass(/\bbtn\b/);
    await expect(el).not.toHaveClass(/\bghost\b/);
    const bg = await el.evaluate((n) => getComputedStyle(n).backgroundColor);
    expect(bg, `${id} has a fill at rest`).not.toBe("rgba(0, 0, 0, 0)");
    const box = await el.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(phone ? 36 : 26);
  }
  // header actions stay inside the panel
  const pb = (await panel.boundingBox())!;
  const ob = (await panel.getByTestId("open-full").boundingBox())!;
  expect(ob.x + ob.width).toBeLessThanOrEqual(pb.x + pb.width + 1);
  if (!phone) {
    await expect(row).not.toBeFocused();
    await page.keyboard.press("Escape");
    await row.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByTestId("client-row").nth(1)).toBeFocused();
  }
});
