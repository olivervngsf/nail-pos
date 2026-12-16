import { expect, test } from "@playwright/test";

// Walk-ins + turns (test copy): desk adds a walk-in → waits on the waitlist (not on the grid); seat with a tech
// (turn order shown as facts) → moves into that tech's column + an open ticket; another walks out → recorded.
test("walk-in waitlist: add, seat with a tech, walked out", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const phone = test.info().project.name === "phone";
  // Fixed 4:30 PM today: the sample bookings leave a tech free then, so "Next turn" always shows (any hour the test runs).
  const t = new Date(); t.setHours(16, 30, 0, 0);
  await page.clock.setFixedTime(t);
  await page.goto("/calendar");
  // Desktop: waitlist on the left (Booking board Cal). Phone: behind the "waiting" pill.
  const list = async () => {
    if (!phone) return page.getByTestId("waitlist");
    await page.getByTestId("wait-pill").click();
    return page.getByRole("dialog").getByTestId("waitlist");
  };
  const count = phone ? page.getByTestId("wait-pill") : page.getByTestId("wait-count");
  await expect(count).toContainText("0 waiting");

  const add = async (name: string) => {
    await (await list()).getByTestId("walkin-new").click();
    await page.getByTestId("walkin-name").fill(name);
    await page.getByTestId("walkin-svc").first().click();
    await page.getByTestId("walkin-save").click();
  };
  await add("Bao Tran");
  await expect(count).toContainText("1 waiting");
  await expect(page.locator('[data-testid="cal-block"][data-name="Bao Tran"]')).toHaveCount(0);   // waiting = not on the grid

  // Seat Bao with Kim: turn order is shown, one is marked Next turn.
  const card = (await list()).getByTestId("wait-card").filter({ hasText: "Bao Tran" });
  await expect(card).toContainText("B1");
  await card.click();
  await expect(page.getByRole("dialog").getByText("Next turn")).toBeVisible();
  await page.getByTestId("seat-Kim").click();
  await page.getByTestId("seat-save").click();
  await expect(page.getByText("Bao Tran → Kim")).toBeVisible();
  await expect(page.locator('[data-testid="cal-block"][data-name="Bao Tran"]')).toHaveCount(1);
  await expect(count).toContainText("0 waiting");

  // Second walk-in walks out.
  await add("Vy Ho");
  await (await list()).getByTestId("wait-card").filter({ hasText: "Vy Ho" }).click();
  await page.getByTestId("walked-out").click();
  await expect(page.getByText(/Vy Ho walked out after \d+ min/)).toBeVisible();
  await expect(count).toContainText("0 waiting");

  // Bao's ticket is open at checkout with Kim.
  await page.goto("/checkout");
  await expect(page.getByText("Bao Tran").first()).toBeVisible();
  expect(errors).toEqual([]);
});

// Waiting client: what they want + client facts, "Seat now with" free or almost free techs first, or book a later time.
test("waiting client: wants, seat now with, book a later time", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const phone = test.info().project.name === "phone";
  const t = new Date(); t.setHours(16, 30, 0, 0);
  await page.clock.setFixedTime(t);
  await page.goto("/calendar");
  const list = async () => {
    if (!phone) return page.getByTestId("waitlist");
    await page.getByTestId("wait-pill").click();
    return page.getByRole("dialog").getByTestId("waitlist");
  };
  const count = phone ? page.getByTestId("wait-pill") : page.getByTestId("wait-count");
  await (await list()).getByTestId("walkin-new").click();
  await page.getByTestId("walkin-name").fill("Mia Vo");
  await page.getByTestId("walkin-svc").first().click();
  await page.getByTestId("walkin-save").click();
  await expect(count).toContainText("1 waiting");

  await (await list()).getByTestId("wait-card").filter({ hasText: "Mia Vo" }).click();
  await expect(page.getByTestId("wait-facts")).toContainText("Wants");
  await expect(page.getByRole("dialog").getByText("Seat now with")).toBeVisible();
  await page.getByTestId("book-later").click();
  await expect(page.getByTestId("book-name")).toHaveValue("Mia Vo");             // name + service carried over
  await expect(page.getByRole("button", { name: /^Remove / }).first()).toBeVisible();
  await page.getByTestId("book-save").click();
  await expect(count).toContainText("0 waiting");                                  // off the waitlist once booked
  if (!phone) await expect(page.locator('[data-testid="cal-block"][data-name="Mia Vo"]')).toHaveCount(1);  // phone grid = one tech at a time
  expect(errors).toEqual([]);
});

// Live board (desktop left panel): busy / free counts, each tech's state, numbered waitlist with wait time.
test("live board: tech states + numbered waitlist", async ({ page }) => {
  test.skip(test.info().project.name === "phone", "the live board is the desktop left panel; phones use the waiting pill");
  const t = new Date(); t.setHours(16, 30, 0, 0);
  await page.clock.setFixedTime(t);
  await page.goto("/calendar");
  const board = page.getByTestId("live-board");
  await expect(board).toContainText("Live board");
  await expect(board.locator('[data-testid^="lb-"]').first()).toBeVisible();
  await expect(board.getByText("Not in").first()).toBeVisible();          // Ngọc is not clocked in (sample day)
  // Dec 15 (Oliver): turns show on EVERY tech row, busy and not in too, not only on free ones
  const rows = board.locator("button.lb-row");
  const n = await rows.count();
  expect(n).toBeGreaterThan(2);
  for (let i = 0; i < n; i++) await expect(rows.nth(i).getByTestId("tech-turns")).toHaveText(/^\d+ turns?$/);
  await board.getByTestId("walkin-new").click();
  await page.getByTestId("walkin-name").fill("Lan Le");
  await page.getByTestId("walkin-svc").first().click();
  await page.getByTestId("walkin-save").click();
  const row = board.getByTestId("wait-card").filter({ hasText: "Lan Le" });
  await expect(row).toContainText("1");                                 // position in line
  await expect(row).toContainText("0m");                                // waited
});
