import { expect, test } from "@playwright/test";

// Founder Admin (test copy = sample salons): Home = alerts inbox, Handled hides one; Salons tab = Today to-dos + table views + side panel + add-salon drawer.
test("admin: inbox, handled, salons table, filters, add salon drawer", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "table columns are desktop; phone.spec checks the phone list + panel");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/admin");
  await expect(page.getByTestId("inbox-sum")).toContainText("5 things need you today");
  await expect(page.getByTestId("alert")).toHaveCount(5);
  await expect(page.getByTestId("alert").first()).toContainText("Stripe paused payouts");
  await expect(page.getByTestId("today-total")).toContainText("$8,412");
  // no sales per salon on Home: a word instead
  await expect(page.getByTestId("home-use").filter({ hasText: "Busy week" })).toHaveCount(1);
  await expect(page.getByRole("complementary", { name: "All salons today" })).not.toContainText("$3,410");
  await expect(page.getByTestId("done-today")).toContainText("Oliver");

  await page.getByTestId("alert").nth(1).getByTestId("handled").click();
  await expect(page.getByTestId("alert")).toHaveCount(4);
  await expect(page.getByTestId("done-today").locator(".lr")).toHaveCount(2);

  await page.goto("/admin/salons");
  // A + H (Dec 17): Today = one summary line + one to-do per salon with one verb button; tick = struck until tomorrow.
  await expect(page.getByTestId("brief")).toContainText("2 need you now, 3 to look at");
  const todos = page.getByTestId("todo");
  await expect(todos).toHaveCount(5);
  await expect(todos.first()).toContainText("Happy Nails · Stripe paused payouts");
  await expect(todos.first().getByTestId("todo-act")).toHaveText("Call Minh");
  await expect(todos.first().getByTestId("todo-act")).toHaveClass(/primary/);
  await expect(page.getByTestId("todo-done").filter({ hasText: "Lotus Nails" })).toContainText("Oliver");
  const doneBefore = await page.getByTestId("todo-done").count();
  await todos.filter({ hasText: "Bella Nails" }).getByTestId("todo-tick").click();
  await expect(todos).toHaveCount(4);
  await expect(page.getByTestId("todo-done")).toHaveCount(doneBefore + 1);
  await expect(page.getByTestId("setting-up")).toContainText("Kim’s Nails");

  // K: one table, preset views, totals row, one short health reason, setting up ≠ broken.
  const rows = page.getByTestId("salon-row");
  await expect(rows).toHaveCount(6);
  await expect(rows.first()).toHaveAttribute("data-tone", "bad");
  await expect(rows.filter({ hasText: "Happy Nails" }).getByTestId("why")).toHaveText("Stripe paused payouts");
  await expect(rows.filter({ hasText: "Kim’s Nails" })).toContainText("Setting up");
  await expect(page.getByTestId("totals")).toContainText("6 salons · 42 people");
  await expect(page.getByTestId("total-money")).toHaveText("$49/mo");
  await expect(page.getByTestId("salon-list")).not.toContainText("$3,410");
  await page.getByTestId("v-setup").click();
  await expect(rows).toHaveCount(2);
  await page.getByTestId("v-paying").click();
  await expect(rows).toHaveCount(2);
  await page.getByTestId("v-checkin").click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Lotus Nails");
  await page.getByTestId("v-all").click();
  await expect(rows).toHaveCount(6);
  const kim = rows.filter({ hasText: "Kim’s Nails" });
  await expect(kim.getByTestId("need")).toContainText("Overdue 2 days");

  // Row → side panel: ‹ › next salon, a check opens its tab, Esc closes.
  await rows.filter({ hasText: "Bella Nails" }).click();
  await expect(page.getByTestId("panel-name")).toHaveText("Bella Nails & Spa");
  await expect(page.getByTestId("p-stripe")).toContainText("Quiet 3h");
  await expect(page.getByTestId("p-stripe")).toHaveAttribute("href", /\?tab=stripe$/);
  await page.getByTestId("panel-next").click();
  await expect(page.getByTestId("panel-name")).toHaveText("Happy Nails");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("salon-panel")).toHaveCount(0);

  // 3 dots → log a check-in (test version keeps it on the screen)
  await kim.getByTestId("row-menu").click();
  await expect(page.getByRole("menu")).toContainText("Archive salon");
  await page.getByTestId("m-checkin").click();
  await page.getByTestId("checkin-save").click();
  await expect(page.getByTestId("checkin-form").getByRole("alert")).toContainText("Pick how it was");
  await page.getByTestId("checkin-form").getByRole("button", { name: "Happy" }).click();
  await page.getByLabel("What did we see or hear?").fill("Printer works now.");
  await page.getByLabel("What do they need from us?").fill("Send the gift card guide");
  await page.getByTestId("checkin-save").click();
  await expect(kim.getByTestId("last-checkin")).toContainText("Today");
  await expect(kim.getByTestId("need")).toContainText("Send the gift card guide");

  // 3 dots → edit details (owner joined = owner fields are theirs), archive asks for the name
  await kim.getByTestId("row-menu").click();
  await page.getByTestId("m-edit").click();
  await expect(page.getByTestId("edit-form")).toContainText("theirs to change");
  await page.keyboard.press("Escape");
  await kim.getByTestId("row-menu").click();
  await page.getByTestId("m-archive").click();
  await expect(page.getByTestId("archive-go")).toBeDisabled();
  await page.getByLabel(/Type the salon name/).fill("Kim’s Nails");
  await expect(page.getByTestId("archive-go")).toBeEnabled();
  await page.keyboard.press("Escape");

  await page.getByTestId("add-salon-open").click();
  await page.getByLabel("Salon name").fill("Rose Nails");
  await page.getByTestId("add-salon-go").click();
  await expect(page.getByTestId("add-salon").getByRole("alert")).toContainText("owner name are needed");
  expect(errors).toEqual([]);
});

// Salon page (board A2 + A8): totals, health rows, open alerts + Handled, activity filters, call note.
// Follow-ups (Dec 17): Ctrl K finds a salon and opens its panel; Home money tiles open Salons on a view; phones show a totals line.
test("admin: ctrl k, money tiles, phone totals", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/admin");
  await expect(page.getByTestId("our-money")).toBeVisible();
  await expect(page.getByTestId("money-paid")).toContainText("$");
  await expect(page.getByTestId("money-pilots")).toContainText("Pilots ending soon");
  await page.getByTestId("money-pilots").click();
  await expect(page).toHaveURL(/\/admin\/salons\?view=pilot/);
  await expect(page.getByTestId("v-pilot")).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("admin-find-open").click();
  await expect(page.getByTestId("admin-find")).toBeVisible();
  const first = page.getByTestId("admin-find-item").first();
  const name = ((await first.locator(".fa-t").textContent()) ?? "").trim().split(" ")[0];
  await page.getByTestId("admin-find-input").fill(name);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("admin-find")).toHaveCount(0);
  await expect(page.getByTestId("panel-name")).toContainText(name);

  if (info.project.name !== "phone") {
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    await expect(page.getByTestId("admin-find")).toBeVisible();
    await page.getByTestId("admin-find-input").fill("wait");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/admin\/waitlist/);
    await page.goto("/admin/salons"); await expect(page.getByTestId("totals-phone")).toBeHidden();
  } else {
    await page.goto("/admin/salons");
    await expect(page.getByTestId("totals-phone")).toBeVisible();
    await expect(page.getByTestId("totals-phone")).toContainText("paying");
  }
  expect(errors).toEqual([]);
});

test("admin: salon page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/admin/salons");
  await page.getByTestId("salon-row").filter({ hasText: "Happy Nails" }).click();
  await page.getByTestId("open-full").click();
  await expect(page.getByTestId("salon-name")).toHaveText("Happy Nails");
  await expect(page.getByTestId("salon-health")).toHaveText("Needs us now");
  await expect(page.getByTestId("salon-today")).toContainText("$1,550");
  await expect(page.getByTestId("h-stripe")).toContainText("Payouts paused");
  await expect(page.getByTestId("salon-alert")).toHaveCount(2);
  await page.getByTestId("salon-alert").first().getByRole("button", { name: "Handled" }).click();
  await expect(page.getByTestId("salon-alert")).toHaveCount(1);
  await page.getByLabel("Call note").fill("Owner sends the bank paper tonight.");
  await page.getByTestId("note-save").click();

  // One tab per check; a check on the overview opens its tab.
  await page.getByTestId("h-stripe").click();
  await expect(page).toHaveURL(/tab=stripe/);
  await expect(page.getByTestId("tab-body-stripe")).toContainText("Card payment");
  await page.getByTestId("tab-texting").click();
  await expect(page.getByTestId("h-texting").getByRole("button", { name: "Approved" })).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("tab-speed").click();
  await expect(page.getByTestId("tab-body-speed")).toContainText("Page load");
  await page.getByTestId("tab-activity").click();
  const act = page.getByTestId("activity").getByTestId("act-row");
  await expect(act).toHaveCount(10);
  await expect(act.first()).toContainText("Owner sends the bank paper tonight.");
  await page.getByTestId("act-money").click();
  await expect(act).toHaveCount(2);

  // Straight from the table to a tab
  await page.goto("/admin/salons");
  await page.getByTestId("salon-row").filter({ hasText: "Bella Nails" }).click();
  await page.getByTestId("p-texting").click();
  await expect(page.getByTestId("tab-body-texting")).toContainText("Texting");
  expect(errors).toEqual([]);
});

test("admin: support access in the side panel + salon page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/admin/salons");
  // Sample: Happy Nails' owner turned support on; Cosmo's did not.
  await page.getByTestId("salon-row").filter({ hasText: "Happy Nails" }).click();
  const card = page.getByTestId("support-card");
  await expect(card).toHaveAttribute("data-on", "1");
  await expect(page.getByTestId("support-state")).toContainText(/On · \d+h/);
  await expect(page.getByTestId("support-open")).toBeVisible();
  await page.getByTestId("open-full").click();
  await expect(page.getByTestId("fact-support")).toContainText("On");
  await page.getByTestId("support-end").click();
  await expect(page.getByTestId("support-card")).toHaveAttribute("data-on", "0");
  await expect(page.getByTestId("fact-support")).toContainText("Off");
  await expect(page.getByTestId("support-ask")).toContainText("Ask Minh");

  await page.goto("/admin/salons");
  await page.getByTestId("salon-row").filter({ hasText: "Cosmo Nails" }).click();
  await expect(page.getByTestId("support-card")).toHaveAttribute("data-on", "0");
  await expect(page.getByTestId("support-ask")).toHaveAttribute("href", /^sms:/);
  expect(errors).toEqual([]);
});

// Dec 17 (Oliver: "admin → Settings opened Lan's account"): an admin with no salon gets their OWN profile in Founder
// Admin, never a salon profile a past login left on this browser.
test("admin: Profile opens the admin's own profile", async ({ page }) => {
  await page.goto("/admin");
  await page.evaluate(() => localStorage.setItem("nailpos.me", JSON.stringify({ name: "Lan Nguyen", role: "owner", salonId: "x", salonName: "Lotus Test Nails", salons: [] })));
  const acct = page.getByTestId("admin-account").filter({ visible: true }).first();
  await acct.click();
  await page.getByTestId("go-me").filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/admin\/profile$/);
  await expect(page.getByTestId("admin-profile")).toContainText("PolishOS admin");
  await expect(page.getByTestId("admin-profile")).not.toContainText("Lan Nguyen");
});

// Dec 18 (Oliver: "Settings from admin should show admin settings, not owner"): the admin menu never opens salon Settings.
test("admin: Settings opens Founder Admin System", async ({ page }) => {
  await page.goto("/admin");
  await page.getByTestId("admin-account").filter({ visible: true }).first().click();
  await expect(page.getByTestId("go-activity")).toHaveCount(0);
  await page.getByTestId("go-settings").filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/admin\/system$/);
});
