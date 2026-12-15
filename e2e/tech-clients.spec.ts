import { expect, test } from "@playwright/test";
import { cancelFromCalendar, pinDay } from "./tech-helpers";

// Tech phone plan PR 4 (Dec 14, Oliver): My clients = only the clients I did or booked, phone as ••last 4, Due back
// first, search by name or last 4; one Rebook button that says the day + time; Rebook after Finish on the ticket.

// Dec 15 (Oliver): the Clients tab is OFF for techs until the owner turns it on in Settings → Roles. These tests turn it on
// on the device (test copy keeps role switches in localStorage); the first test checks the default.
const DEMO_SALON = "00000000-0000-4000-8000-00000000de00";
test.beforeEach(async ({ page }, info) => {
  await pinDay(page);
  if (!info.title.startsWith("clients tab off")) await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ tech: { "tech.clients": true } })), `nailpos.roles.${DEMO_SALON}`);
});

test("clients tab off by default: no tab, the page says ask the owner", async ({ page }) => {
  await page.goto("/t");
  await expect(page.getByTestId("tab-home")).toBeVisible();
  await expect(page.getByTestId("tab-clients")).toHaveCount(0);
  await page.goto("/t/clients");
  await expect(page.getByTestId("cl-off")).toContainText("Settings → Roles");
  await expect(page.getByTestId("my-client")).toHaveCount(0);
});

test("clients tab: owner turns it on in Roles", async ({ page }) => {
  await page.goto("/t");
  await expect(page.getByTestId("tab-clients")).toBeVisible();
});

test("my clients: Clients tab, due back first, ••last 4, search", async ({ page }) => {
  await page.goto("/t");
  await page.getByTestId("tab-clients").click();
  await expect(page).toHaveURL(/\/t\/clients/);
  await expect(page.getByTestId("tab-clients")).toHaveAttribute("aria-current", "page");
  const due = page.getByTestId("cl-due-list");
  await expect(due).toContainText("Hoa Nguyen");
  await expect(due).toContainText("days late");
  await expect(page.getByTestId("cl-recent-list")).toContainText("Jenny Vo");
  await expect(page.getByTestId("cl-due-list")).not.toContainText("Jenny Vo");
  await expect(page.locator("main, body")).not.toContainText("+1408");
  await page.getByTestId("cl-search").fill("0193");
  await expect(page.getByTestId("my-client")).toHaveCount(1);
  await expect(page.getByTestId("my-client")).toContainText("Kelly Tran");
  await page.getByTestId("cl-search").fill("zzz");
  await expect(page.getByTestId("cl-empty")).toBeVisible();
});

test("rebook from My clients: same services, suggested day + time, back on the calendar", async ({ page }) => {
  await page.goto("/t/clients");
  await page.getByRole("button", { name: /Hoa Nguyen/ }).click();
  const sheet = page.getByTestId("cl-sheet");
  await expect(sheet.getByTestId("cl-phone")).toHaveText("••0188");
  await expect(sheet.getByTestId("cl-gap")).toHaveText("Every 4 weeks");
  await expect(sheet.getByTestId("cl-last")).toContainText("Regular spa pedicure + Gel color change - hands");
  const rebook = sheet.getByTestId("cl-rebook");
  await expect(rebook).toContainText(/Rebook · \w{3}, \w{3} \d+ · 1:00 PM/);
  await rebook.click();
  await expect(page).toHaveURL(/\/t\/book\?client=/);
  await expect(page.locator(".bw-slot.on")).toHaveText("1:00 PM");
  await page.getByTestId("sb-next").click();
  await expect(page.locator(".pbody")).toContainText("Hoa Nguyen");
  await expect(page.locator(".pbody")).toContainText("Regular spa pedicure + Gel color change - hands · 75 min");
  await page.getByTestId("sb-book").click();
  await page.getByTestId("sb-finish").click();
  await expect(page).toHaveURL(/\/t\/schedule\?d=/);
  await expect(page.getByText(/Hoa/).first()).toBeVisible();
  // Booked now: the sheet offers the booking instead of a second Rebook
  await page.goto("/t/clients");
  await expect(page.getByRole("button", { name: /Hoa Nguyen/ }).getByTestId("cl-booked")).toBeVisible();
});

test("rebook after Finish on the ticket", async ({ page }) => {
  await cancelFromCalendar(page, /Mai Pham/); // saves Kim's sample day on the device
  await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem("nailpos.appts.v1") || "{}");
    c["demo-appt-6"] = { ...c["demo-appt-6"], status: "arrived", ticketId: "tk-rosa", ticketStatus: "open" };
    localStorage.setItem("nailpos.appts.v1", JSON.stringify(c));
  });
  await page.goto("/t/ticket/tk-rosa");
  await page.getByTestId("send-desk").click();
  await page.getByTestId("send-yes").click();
  const rebook = page.getByTestId("tk-rebook");
  await expect(rebook).toHaveText(/Rebook Rosa in 3 weeks/);
  await rebook.click();
  await expect(page).toHaveURL(/\/t\/book\?rebook=demo-appt-6/);
  // the sample booking's "Fill" isn't on the menu any more → pick the service, then the same time is picked for you
  await expect(page.locator(".pbody h2")).toContainText("Rosa Diaz");
  await page.getByTestId("sb-svc").first().click();
  await page.getByTestId("sb-next").click();
  await expect(page.locator(".bw-slot.on")).toHaveText("11:30 AM");
});
