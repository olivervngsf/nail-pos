import { expect, test } from "@playwright/test";

// Live sessions (Dec 14, Oliver picked "A + slow trace on over time"): in-chair blocks fill with time used, one lap of light
// only when a session changes on screen (never on load), and a slow orange trace only on over-time sessions.
test("live sessions: no lap on load, one lap on Start, fill + over-time trace", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const phone = test.info().project.name === "phone";

  await page.goto("/today?view=board");
  await expect(page.getByTestId("today-board")).toBeVisible();
  await expect(page.getByTestId("lap")).toHaveCount(0); // nothing laps on page load
  if (phone) await page.getByTestId("board-stage-here").click();
  const here = page.locator('[data-testid="board-card"][data-stage="here"]').filter({ has: page.getByTestId("board-step-chair") });
  if (await here.count()) {
    const name = await here.first().getAttribute("data-name");
    await here.first().getByTestId("board-step-chair").click();
    const save = page.getByTestId("seat-save");
    if (await save.isVisible({ timeout: 800 }).catch(() => false)) { await page.locator('[data-testid^="seat-"][aria-pressed]').first().click(); await save.click(); }
    if (phone) await page.getByTestId("board-stage-chair").click();
    const card = page.locator(`[data-testid="board-card"][data-stage="chair"][data-name="${name}"]`);
    await expect(card).toHaveCount(1);
    await expect(card.getByTestId("lap")).toHaveCount(1);    // one lap (hidden under reduced motion, still in the page)
    await expect(card.getByTestId("lap")).toHaveCount(0, { timeout: 4000 }); // …and it goes away by itself
  }
  // over time, not finished = the one looping trace; only on To bill cards that ran over
  for (const tr of await page.getByTestId("trace-over").all()) {
    await expect(tr.locator("xpath=..")).toHaveAttribute("data-stage", "bill");
  }

  await page.goto("/calendar");
  await expect(page.getByTestId("cal-grid")).toBeVisible();
  await expect(page.getByTestId("lap")).toHaveCount(0);
  for (const b of await page.locator(".cb.chair").all()) {
    expect(await b.evaluate((el) => (el as HTMLElement).style.getPropertyValue("--used"))).toMatch(/^\d+%$/);
  }
  for (const tr of await page.getByTestId("trace-over").all()) await expect(tr.locator("xpath=..")).toHaveClass(/\bready\b/);
  expect(errors).toEqual([]);
});
