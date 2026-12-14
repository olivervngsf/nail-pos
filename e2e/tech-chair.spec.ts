import { expect, test, type Page } from "@playwright/test";

// Tech phone plan PR 1 (Dec 14, Oliver): the In chair card uses the desk's live look (blue fill + light trace,
// orange over time), two buttons with two jobs (small + Add service, dark Finish · $X), no tiles repeating the tabs.
// Ticket page: Finish sits in a sticky bar with the total; tapping it asks once in a small box; no eyebrows.

async function seat(page: Page, minsAgo: number) {
  // save Kim's sample day on the device (any tech change does), then seat Rosa Diaz in Kim's chair
  await page.goto("/t/book");
  await page.getByRole("button", { name: /Mai Pham/ }).click();
  await page.getByTestId("sb-cancel").click();
  await page.getByTestId("sb-cancel-yes").click();
  await expect(page.getByText(/^Canceled /)).toBeVisible();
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
