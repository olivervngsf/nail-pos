import { expect, test } from "@playwright/test";

// Ready to pay (Dec 14, Oliver: "the tech clicked Finish and the front desk had no way to know").
// The tech's Finish (tech_ready) shows on the desk everywhere: a pop-up with Charge $X, the calendar block turns solid
// orange, the booking drawer gets a "Ready to pay" step and its main button becomes Charge $X.
// Database side: supabase/tests/ready_to_pay.sql.

test("desk sees the tech finished: pop-up, calendar, drawer Charge $X", async ({ page, isMobile }) => {
  await page.goto("/calendar?view=day");
  if (isMobile) await page.locator(".cal-phonestaff .chip", { hasText: "Tuyết" }).click(); // phones show one tech at a time
  await page.locator('[data-testid="cal-block"][data-name="Sara Lopez"]').first().click();
  await page.getByTestId("check-in").click();
  await page.waitForURL(/\/checkout\/[^/?]+/);
  const ticketId = page.url().split("/checkout/")[1].split("?")[0];
  // The tech taps Finish on their phone (what ready_tickets / the slip page copy onto this device).
  const apptId = await page.evaluate((tid) => {
    const c = JSON.parse(localStorage.getItem("nailpos.tickets.v1") || "{}");
    c[tid] = { ...c[tid], readyAt: new Date().toISOString(), readyBy: "Tuyet" };
    localStorage.setItem("nailpos.tickets.v1", JSON.stringify(c));
    const a = JSON.parse(localStorage.getItem("nailpos.appts.v1") || "{}");
    return (Object.values(a) as { id: string; ticketId?: string }[]).find((x) => x.ticketId === tid)!.id;
  }, ticketId);

  await page.goto("/calendar?view=day");
  const alert = page.getByTestId("ready-alert");
  await expect(alert).toContainText("Tuyet finished Sara Lopez");
  await expect(page.getByTestId("ready-charge")).toContainText("Charge $55.00");
  if (!isMobile) await expect(page.locator('[data-testid="cal-block"][data-ready="1"]')).toHaveAttribute("data-name", "Sara Lopez");
  await page.getByTestId("ready-got").click();
  await expect(alert).toHaveCount(0);

  await page.goto(`/calendar?view=day&appt=${apptId}`);
  await expect(page.getByTestId("appt-status")).toHaveText("Ready to pay");
  await expect(page.getByTestId("ready-line")).toContainText("Tuyet finished");
  await expect(page.locator(".ad-steps li.now")).toHaveText("Finished");
  await expect(page.getByTestId("charge-btn")).toContainText("Charge $55.00");
  await page.getByTestId("charge-btn").click();
  await page.waitForURL(new RegExp(`/checkout/${ticketId}\\?pay=1`));
});
