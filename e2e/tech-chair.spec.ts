import { expect, test, type Page } from "@playwright/test";
import { cancelFromCalendar, pinDay } from "./tech-helpers";

// Tech phone plan PR 1 (Dec 14, Oliver): the In chair card uses the desk's live look (blue fill + light trace,
// orange over time), two buttons with two jobs (small + Add service, dark Finish · $X), no tiles repeating the tabs.
// Ticket page: Finish sits in a sticky bar with the total; tapping it asks once in a small box; no eyebrows.

test.beforeEach(async ({ page }) => pinDay(page));

async function seat(page: Page, minsAgo: number) {
  // save Kim's sample day on the device (any tech change does), then seat Rosa Diaz in Kim's chair
  await cancelFromCalendar(page, /Mai Pham/);
  await page.evaluate((ago) => {
    const c = JSON.parse(localStorage.getItem("nailpos.appts.v1") || "{}");
    const a = c["demo-appt-6"];
    const start = new Date(Date.now() - ago * 60000);
    const len = new Date(a.end).getTime() - new Date(a.start).getTime();
    c["demo-appt-6"] = { ...a, start: start.toISOString(), end: new Date(start.getTime() + len).toISOString(), status: "arrived", arrivedAt: start.toISOString(), ticketId: "tk-rosa", ticketStatus: "open" };
    localStorage.setItem("nailpos.appts.v1", JSON.stringify(c));
  }, minsAgo);
  await page.goto("/t");
}

test("in chair card: desk colours, blue trace, small Add + dark Finish, no repeat tiles", async ({ page }) => {
  await seat(page, 5);
  const card = page.getByTestId("in-chair");
  await expect(card).toContainText("Rosa Diaz");
  await expect(card).toHaveAttribute("data-state", "chair");
  await expect(card.getByTestId("trace-chair")).toHaveCount(1);
  await expect(card.getByTestId("in-chair-add")).toHaveAttribute("href", "/t/ticket/tk-rosa");
  await expect(card.getByTestId("in-chair-finish")).toHaveAttribute("href", "/t/ticket/tk-rosa?finish=1");
  await expect(card.getByTestId("in-chair-finish")).toContainText(/Finish · \$\d/);
  await expect(page.locator(".t-tiles")).toHaveCount(0);
  // one dark button on the screen
  await expect(page.locator(".pbody .btn.primary:visible")).toHaveCount(1);
});

test("over the usual time = orange trace + plain words", async ({ page }) => {
  await seat(page, 300);
  const card = page.getByTestId("in-chair");
  await expect(card).toHaveAttribute("data-state", "over");
  await expect(card.getByTestId("trace-over")).toHaveCount(1);
  await expect(card.getByTestId("in-chair-over")).toContainText("over the usual time");
});

test("ticket: Finish lives in the bottom bar with the total and asks once", async ({ page }) => {
  await page.goto("/t/ticket/demo-ticket");
  await expect(page.getByTestId("my-lines")).toContainText("Fill");
  await expect(page.locator(".pbody .eyebrow")).toHaveCount(0);
  const bar = page.getByTestId("tk-bar");
  await expect(bar).toContainText("1 service");
  await expect(bar).toContainText("$40.00");
  await expect(page.getByTestId("custom-add")).not.toHaveClass(/primary/);
  await bar.getByTestId("send-desk").click();
  await expect(page.getByTestId("send-ask")).toContainText("$40.00");
  await page.getByTestId("send-no").click();
  await expect(page.getByTestId("send-ask")).toHaveCount(0);
});

test("Finish from Home opens the ticket on the finish question", async ({ page }) => {
  await page.goto("/t/ticket/demo-ticket?finish=1");
  await expect(page.getByTestId("send-ask")).toBeVisible();
});

test("Finished ticket is secondary on Home: next client first, quiet row below (Oliver, Dec 15)", async ({ page }) => {
  await seat(page, 30);
  await expect(page.getByTestId("in-chair")).toHaveAttribute("data-state", "chair");
  // As if the tech tapped Finish: the booking's ticket is ready to pay.
  await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem("nailpos.appts.v1") || "{}");
    c["demo-appt-6"] = { ...c["demo-appt-6"], ticketReady: true, readyAt: new Date().toISOString() };
    localStorage.setItem("nailpos.appts.v1", JSON.stringify(c));
  });
  await page.reload();
  const row = page.getByTestId("in-chair");
  await expect(row).toHaveAttribute("data-state", "ready");
  await expect(row).toContainText("Rosa Diaz");
  await expect(row.getByTestId("in-chair-ready")).toContainText(/front desk charges \$\d/);
  await expect(row.getByTestId("in-chair-finish")).toHaveCount(0);
  const next = page.getByTestId("next-client");
  if (await next.count()) expect((await next.boundingBox())!.y).toBeLessThan((await row.boundingBox())!.y);
});

test("ticket Back goes where the tech came from: Calendar or Home (Oliver, Dec 15)", async ({ page }) => {
  await page.goto("/t/ticket/demo-ticket?from=cal");
  await expect(page.getByTestId("tk-back")).toHaveText("‹ Calendar");
  await page.getByTestId("tk-back").click();
  await expect(page).toHaveURL(/\/t\/schedule/);
  await page.goto("/t/ticket/demo-ticket");
  await expect(page.getByTestId("tk-back")).toHaveText("‹ Home");
  await page.getByTestId("tk-back").click();
  await expect(page).toHaveURL(/\/t$/);
});

test("tapping the next client on Home opens its details right there, no jump to Calendar (Oliver, Dec 15)", async ({ page }) => {
  await page.clock.setFixedTime((() => { const d = new Date(); d.setHours(9, 0, 0, 0); return d; })());
  await page.goto("/t");
  await page.getByTestId("next-client").click();
  await expect(page.getByTestId("appt-detail")).toBeVisible();
  await expect(page).toHaveURL(/\/t$/);
  const change = page.getByTestId("sched-change");
  if (await change.count()) await expect(change).toHaveAttribute("href", /from=home/);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("appt-detail")).toHaveCount(0);
  await expect(page).toHaveURL(/\/t$/);
});
