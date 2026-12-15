import { expect, test, type Page } from "@playwright/test";
import { cancelFromCalendar, pinDay } from "./tech-helpers";

// Tech changes + cancels own bookings on their phone (Dec 12). Test copy = Kim's sample day, saved on the device.
// The database enforces the same rules (supabase/tests/tech_booking_powers.sql); here we check what the tech sees.

// Since PR 3 (Dec 14) booking starts on My calendar: tap a booking → details → Change / Cancel opens the Book steps.
async function openLan(page: Page) {
  await page.goto("/t/schedule");
  await page.getByRole("button", { name: /Lan Tran/ }).click();
  await expect(page.getByTestId("appt-detail")).toBeVisible();
}

async function openFirst(page: Page) {
  await openLan(page);
  await page.getByTestId("sched-change").click();
  await expect(page.getByTestId("sb-detail")).toBeVisible();
}

test.beforeEach(async ({ page }) => pinDay(page));

test("tech changes the time of their own booking", async ({ page }) => {
  await openFirst(page);
  await page.getByTestId("sb-change").click();
  await page.getByTestId("sb-next").click();
  await page.locator(".bw-day").nth(1).click(); // tomorrow: today may have no free time left
  await page.getByTestId("sb-slot").last().click();
  await page.getByTestId("sb-next").click();
  await page.getByTestId("sb-save").click();
  await expect(page).toHaveURL(/\/t\/schedule/);
  await expect(page.getByText(/^Changed /)).toBeVisible();
});

test("tech cancels their own booking after a second tap", async ({ page }) => {
  await page.goto("/t/schedule");
  await expect(page.getByTestId("my-appt").first()).toBeVisible();
  const before = await page.getByTestId("my-appt").count();
  await cancelFromCalendar(page, /Lan Tran/);
  await expect(page.getByTestId("my-appt")).toHaveCount(before - 1);
});

test("a paid booking is locked for the tech", async ({ page }) => {
  // cancel another booking first so the sample day is saved on the device, then mark Lan Tran's ticket paid
  await cancelFromCalendar(page, /Rosa Diaz/);
  await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem("nailpos.appts.v1") || "{}");
    c["demo-appt-1"] = { ...c["demo-appt-1"], status: "done", ticketId: "t1", ticketStatus: "paid" };
    localStorage.setItem("nailpos.appts.v1", JSON.stringify(c));
  });
  await page.reload();
  await page.getByRole("button", { name: /Lan Tran/ }).click();
  await expect(page.getByTestId("sched-lock")).toContainText("Paid. Ask the owner to change it.");
  await expect(page.getByTestId("sched-change")).toHaveCount(0);
  await expect(page.getByTestId("sched-cancel")).toHaveCount(0);
});

test("owner turns tech booking + cancelling off in Roles", async ({ page }) => {
  await page.goto("/settings/roles");
  await page.getByTestId("perm-tech-tech.book").click();
  await page.getByTestId("perm-tech-tech.cancel").click();
  await expect(page.getByTestId("roles-short")).toContainText("Tech can change their own bookings.");
  await page.getByTestId("roles-save").click();
  await expect(page.getByTestId("roles-save")).toBeDisabled();
  await openLan(page);
  await expect(page.getByTestId("cal-book")).toHaveCount(0);
  await expect(page.getByTestId("sched-change")).toBeVisible();
  await expect(page.getByTestId("sched-cancel")).toHaveCount(0);
  await page.goto("/t/book");
  await expect(page.getByTestId("sb-book-off")).toBeVisible();
});

test("owner gives one tech their own rule (Kim can't book, column stays on)", async ({ page }) => {
  await page.goto("/settings/roles");
  const kim = page.getByTestId("roles-techs").locator('[data-testid^="tech-own-"]').filter({ hasText: "Kim" }).first();
  await kim.getByTestId("tech-own-tech.book").click();
  await expect(kim.getByTestId("tech-own-reset")).toBeVisible();
  await expect(page.getByTestId("roles-short")).toContainText("1 tech has own rules.");
  await page.getByTestId("roles-save").click();
  await expect(page.getByTestId("roles-save")).toBeDisabled();
  await page.goto("/t/book"); // test copy = Kim
  await expect(page.getByTestId("sb-book-off")).toBeVisible();
  await openLan(page);
  await expect(page.getByTestId("sched-cancel")).toBeVisible(); // only Book was changed for her
});

test("tech changes a booking from My calendar", async ({ page }) => {
  await page.goto("/t/schedule");
  await page.getByRole("button", { name: /Lan Tran/ }).click();
  await expect(page.getByTestId("appt-detail")).toBeVisible();
  await page.getByTestId("sched-cancel").click();
  await expect(page).toHaveURL(/\/t\/book\?open=.*cancel=1/);
  await expect(page.getByTestId("sb-cancel-yes")).toBeVisible();
  await page.getByTestId("sb-back").click();
  await expect(page).toHaveURL(/\/t\/schedule/);
  await page.getByRole("button", { name: /Lan Tran/ }).click();
  await page.getByTestId("sched-change").click();
  await expect(page.getByTestId("sb-detail")).toBeVisible();
  await page.getByTestId("sb-change").click();
  await expect(page.getByTestId("sb-next")).toBeVisible();
});

test("tech adds an upsell to the client in their chair, no slip needed", async ({ page }) => {
  // save the sample day on the device, then seat Rosa Diaz in Kim's chair with an open ticket
  await cancelFromCalendar(page, /Mai Pham/);
  await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem("nailpos.appts.v1") || "{}");
    c["demo-appt-6"] = { ...c["demo-appt-6"], status: "arrived", arrivedAt: new Date(Date.now() - 20 * 60000).toISOString(), ticketId: "tk-rosa", ticketStatus: "open" };
    localStorage.setItem("nailpos.appts.v1", JSON.stringify(c));
  });
  await page.goto("/t");
  await expect(page.getByTestId("in-chair")).toContainText("Rosa Diaz");
  await expect(page.getByTestId("in-chair-add")).toHaveAttribute("href", "/t/ticket/tk-rosa");
  await page.goto("/t/schedule");
  await page.getByRole("button", { name: /Rosa Diaz/ }).click();
  await expect(page.getByTestId("sched-add")).toHaveAttribute("href", /^\/t\/ticket\/tk-rosa\?from=cal&d=\d{4}-\d\d-\d\d$/);
  await expect(page.getByTestId("sched-change")).toHaveCount(0);
});
