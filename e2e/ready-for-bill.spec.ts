import { expect, test } from "@playwright/test";

// Ready for bill (Dec 13, Oliver + Elang): the tech adds upsells while the client is in the chair, then sends the ticket
// to the front desk. After that the tech can't change it; the desk sees "Ready to pay", charges, or lets the tech add more.
// The database enforces the lock (supabase/tests/tech_ready_for_bill.sql); here we check what each side sees.

test("tech adds an upsell, sends to the front desk, then the ticket is locked on the phone", async ({ page }) => {
  await page.goto("/t/ticket/demo-ticket");
  await expect(page.getByTestId("my-lines")).toContainText("Fill");
  await page.getByTestId("custom-name").fill("Chrome powder");
  await page.getByTestId("custom-price").fill("15");
  await page.getByTestId("custom-add").click();
  await expect(page.getByTestId("my-lines")).toContainText("Chrome powder");
  await page.getByTestId("send-desk").click();
  await expect(page.getByTestId("send-ask")).toContainText("$55.00");
  await page.getByTestId("send-yes").click();
  await expect(page.getByTestId("slip-ready")).toContainText("Ready for receipt");
  await expect(page.getByTestId("custom-add")).toHaveCount(0);
  await expect(page.getByTestId("send-desk")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Remove/ })).toHaveCount(0);
  // Never stuck here: Home is one tap away (bar + the finished note).
  await expect(page.getByTestId("tk-back")).toBeVisible();
  await page.getByTestId("ready-home").click();
  await expect(page).toHaveURL(/\/t$/);
});

test("front desk sees Ready to pay and can let the tech add more", async ({ page }) => {
  await page.goto("/checkout");
  await page.getByTestId("new-ticket").click();
  await page.getByTestId("add-service").click();
  await page.getByRole("button", { name: /Gel color manicure/ }).first().click();
  await page.getByTestId("pick-Kim").click();
  await expect(page.getByTestId("line")).toHaveCount(1);
  const id = page.url().split("/checkout/")[1].split("?")[0];
  await page.evaluate((tid) => {
    const c = JSON.parse(localStorage.getItem("nailpos.tickets.v1") || "{}");
    c[tid] = { ...c[tid], readyAt: new Date().toISOString(), readyBy: "Kim" };
    localStorage.setItem("nailpos.tickets.v1", JSON.stringify(c));
  }, id);
  await page.goto("/checkout");
  await expect(page.getByTestId("ready-tag")).toHaveText("Ready to pay");
  await page.goto(`/checkout/${id}`);
  await expect(page.getByTestId("ready-note")).toContainText("Kim finished this ticket");
  await expect(page.getByTestId("charge")).toBeEnabled();
  await page.getByTestId("ready-reopen").click();
  await expect(page.getByTestId("ready-note")).toHaveCount(0);
});

// Start (Dec 13, Oliver): the client sits down, the tech taps Start on the booking → the ticket opens with the booked
// services → add more → Finish ticket. The database side (ticket, lines, in the chair, logged) is supabase/tests/tech_start.sql.
test("tech taps Start on a booking, lands on its ticket, then Finish ticket", async ({ page }) => {
  await page.goto("/t/schedule");
  const rows = page.getByTestId("my-appt");
  await expect(rows.first()).toBeVisible();
  let found = false;
  for (let i = 0; i < await rows.count() && !found; i++) {
    await rows.nth(i).click();
    await expect(page.getByTestId("appt-detail")).toBeVisible();
    if (await page.getByTestId("sched-start").count()) found = true;
    else await page.keyboard.press("Escape");
  }
  test.skip(!found, "no booking left to start in the sample day");
  const svc = (await page.getByTestId("appt-detail").locator(".ad-svc .lr-t").first().textContent()) ?? "";
  await page.getByTestId("sched-start").click();
  await expect(page).toHaveURL(/\/t\/ticket\/demo-start-/);
  await expect(page.getByTestId("my-lines")).toContainText(svc.replace(/\d+ min.*/, "").trim());
  await expect(page.getByTestId("send-desk")).toHaveText("Finish ticket");
  await page.getByTestId("send-desk").click();
  await page.getByTestId("send-yes").click();
  await expect(page.getByTestId("slip-ready")).toContainText("Ready for receipt");
});
