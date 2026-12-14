import { expect, test } from "@playwright/test";

// Booking = ticket (Dec 14, Oliver: Trang's booking said 1 service $85, her paid ticket had 3 services $208).
// Once a booking has a ticket, the booking drawer shows the ticket's services + total, not the old booked copy.
// Database side (appt_list / my_appts): supabase/tests/appt_ticket_services.sql.

test("a service added on the ticket shows on the booking drawer", async ({ page, isMobile }) => {
  await page.goto("/calendar?view=day");
  if (isMobile) await page.locator(".cal-phonestaff .chip", { hasText: "Tuyết" }).click();
  await page.locator('[data-testid="cal-block"][data-name="Sara Lopez"]').first().click();
  await expect(page.locator(".ad-svc")).toHaveCount(1);
  await page.getByTestId("check-in").click();
  await page.waitForURL(/\/checkout\/[^/?]+/);
  const ticketId = page.url().split("/checkout/")[1].split("?")[0];
  // The tech adds a service on their phone (what the slip page / pull copies onto this device).
  const apptId = await page.evaluate((tid) => {
    const c = JSON.parse(localStorage.getItem("nailpos.tickets.v1") || "{}");
    c[tid].lines.push({ id: "extra-1", name: "Regular spa pedicure", minutes: 45, cents: 3800, fromPhone: true, staffId: c[tid].lines[0]?.staffId });
    localStorage.setItem("nailpos.tickets.v1", JSON.stringify(c));
    const a = JSON.parse(localStorage.getItem("nailpos.appts.v1") || "{}");
    return (Object.values(a) as { id: string; ticketId?: string }[]).find((x) => x.ticketId === tid)!.id;
  }, ticketId);

  await page.goto(`/calendar?view=day&appt=${apptId}`);
  await expect(page.locator(".ad-svc")).toHaveCount(2);
  await expect(page.locator(".ad-svc").nth(1)).toContainText("Regular spa pedicure");
  await expect(page.locator(".ad-svc").nth(1)).toContainText("$38.00");
  await expect(page.locator(".drawer .eyebrow", { hasText: /^Client$/ })).toHaveCount(0); // P1: no label over the name
});
