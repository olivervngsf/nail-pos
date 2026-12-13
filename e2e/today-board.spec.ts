import { expect, test } from "@playwright/test";

// Today as a board (design "Twenty CRM ideas" C, test copy): 5 columns, check in moves a card, any day back + forward.
test("today board: columns, check in, other days", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const phone = test.info().project.name === "phone";
  await page.goto("/today?view=board");
  await expect(page.getByTestId("today-board")).toBeVisible();
  if (phone) {
    // phone: one column at a time, picked by stage tiles
    for (const s of ["booked", "here", "chair", "bill", "paid"]) await expect(page.getByTestId(`board-stage-${s}`)).toBeVisible();
    await page.getByTestId("board-stage-booked").click();
  } else {
    for (const s of ["booked", "here", "chair", "bill", "paid"]) await expect(page.getByTestId(`board-col-${s}`)).toBeVisible();
  }
  const booked = page.getByTestId("board-card").and(page.locator('[data-stage="booked"]'));
  const n = await booked.count();
  if (n > 0) {
    const name = await booked.first().getAttribute("data-name");
    await booked.first().getByTestId("board-step-here").click();
    await expect(page.locator(`[data-testid="board-card"][data-stage="here"][data-name="${name}"]`)).toHaveCount(1);
    // check-in fires the desk's "checked in" alert; tap Got it so it doesn't cover the bar
    const got = page.getByTestId("checkin-got");
    await got.first().waitFor({ timeout: 5000 }).then(() => got.first().click(), () => {});
    await expect(page.getByTestId("checkin-alert")).toHaveCount(0);
  }
  // any day, back and forward
  const day = await page.getByTestId("board-day").innerText();
  await page.getByTestId("board-prev").click();
  await expect(page.getByTestId("board-day")).not.toHaveText(day);
  await page.getByTestId("board-next").click();
  await page.getByTestId("board-next").click();
  await expect(page.getByTestId("board-day")).not.toHaveText(day);
  expect(errors).toEqual([]);
});
