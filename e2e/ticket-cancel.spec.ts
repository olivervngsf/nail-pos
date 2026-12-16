import { expect, test } from "@playwright/test";

// Cancel a ticket (Dec 15, Oliver picked C): the front desk cancels with a reason (owner told), a tech asks the desk to
// cancel, and a tech can undo their own wrong Start for 5 minutes. The rule line shows on every ticket.
// Database side: supabase/tests/ticket_cancel.sql.

test("desk cancels a ticket with a reason; it closes and says who + why", async ({ page, isMobile }) => {
  await page.goto("/calendar?view=day");
  if (isMobile) await page.locator(".cal-phonestaff .chip", { hasText: "Tuyết" }).click();
  await page.locator('[data-testid="cal-block"][data-name="Sara Lopez"]').first().click();
  await page.getByTestId("check-in").click();
  await page.waitForURL(/\/checkout\/[^/?]+/);
  await expect(page.getByTestId("ticket-rule")).toContainText("Only the front desk cancels or reopens");

  if (isMobile) { await page.getByTestId("ticket-more").click(); await page.getByTestId("more-cancel").click(); }
  else await page.getByTestId("cancel-ticket").click();
  const dlg = page.getByTestId("cancel-dlg");
  await expect(dlg).toBeVisible();
  await expect(page.getByTestId("cancel-yes")).toBeDisabled(); // a reason first
  await page.getByTestId("reason-other").click();
  await expect(page.getByTestId("cancel-yes")).toBeDisabled(); // Other needs a note
  await page.getByTestId("reason-client_left").click();
  await page.getByTestId("cancel-note").fill("Had to pick up her kid");
  await page.getByTestId("cancel-yes").click();

  await expect(page.getByTestId("canceled")).toBeVisible();
  await expect(page.getByTestId("canceled-line")).toContainText("Client left");
  await expect(page.getByTestId("canceled-note")).toContainText("Had to pick up her kid");
  await expect(page.getByTestId("done-back")).toContainText("Calendar");
});

test("tech undoes a wrong Start within 5 minutes", async ({ page }) => {
  await page.goto("/t");
  await page.evaluate(() => sessionStorage.setItem("nailpos.demoStart.demo-undo", JSON.stringify({ client: "Mai", services: [] })));
  await page.goto("/t/ticket/demo-undo");
  await expect(page.getByTestId("undo-start")).toContainText(/Undo start · [45]:\d\d/);
  await expect(page.getByTestId("ticket-rule")).toBeVisible();
  await page.getByTestId("undo-start").click();
  await page.getByTestId("undo-yes").click();
  await expect(page.getByTestId("slip-closed")).toContainText("Started by mistake");
});

test("after 5 minutes the tech asks the desk; the desk sees it and keeps or cancels", async ({ page }) => {
  // A ticket on the desk + its slip page on the tech's phone (sample copy: same device).
  await page.goto("/checkout");
  const id = await page.evaluate(() => {
    const id = crypto.randomUUID();
    const c = JSON.parse(localStorage.getItem("nailpos.tickets.v1") || "{}");
    c[id] = { id, salonId: "00000000-0000-4000-8000-00000000de00", status: "open", number: 77, createdAt: new Date(Date.now() - 20 * 60_000).toISOString(), lines: [], tips: {}, note: "", client: { phone: "", name: "Rosa" } };
    localStorage.setItem("nailpos.tickets.v1", JSON.stringify(c));
    return id;
  });
  await page.goto(`/t/ticket/${id}`);
  await expect(page.getByTestId("undo-start")).toHaveCount(0); // too late (and not started here)
  await page.getByTestId("ask-cancel").click();
  await page.getByTestId("reason-other_tech").click();
  await page.getByTestId("ask-send").click();
  await expect(page.getByTestId("ask-sent")).toContainText("Wants another tech");

  await page.goto("/checkout");
  const pop = page.getByTestId("ask-alert");
  await expect(pop).toContainText("asks to cancel #77");
  await page.getByTestId("ask-open").click();
  await page.waitForURL(new RegExp(`/checkout/${id}`));
  await expect(page.getByTestId("ask-note")).toContainText("Wants another tech");
  await page.getByTestId("ask-cancel").click();
  await expect(page.getByTestId("reason-other_tech")).toHaveAttribute("aria-pressed", "true"); // starts on the tech's reason
  await page.getByTestId("cancel-yes").click();
  await expect(page.getByTestId("canceled-line")).toContainText("Wants another tech");
});
