import { expect, test } from "@playwright/test";

// Clients (test copy): find by phone, filters, allergy shown first, full history, note on a visit, new client.
test("clients: find by phone, lost regulars, history with a note", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const phone = test.info().project.name === "phone";
  await page.goto("/clients");
  await expect(page.getByTestId("client-row").first()).toBeVisible();

  if (!phone) {
    await page.getByTestId("filter-lost").click();
    await expect(page.getByTestId("client-row")).toHaveCount(2);
    await expect(page.getByText(/2 regulars haven't come in/)).toBeVisible();
    await page.getByTestId("filter-all").click();
  }
  if (!phone) {
    // two clients named Lan Tran: told apart by the last 4 digits + a "Same name" tag
    await expect(page.getByTestId("same-name")).toHaveCount(2);
    // client number (random 5 digits): "#59081" finds the second Lan Tran only
    await page.getByTestId("client-search").fill("#59081");
    await expect(page.getByTestId("client-row")).toHaveCount(1);
    await expect(page.getByTestId("client-row")).toContainText("••0388");
    await page.getByTestId("client-search").fill("");
    await expect(page.getByTestId("client-row")).toHaveCount(6);
  }
  await page.getByTestId("client-search").fill("555-0142");
  await expect(page.getByTestId("client-row")).toHaveCount(1);
  await page.getByTestId("client-row").click();
  // side panel (design B): phone = sheet, wider = panel beside the list
  const panel = page.getByTestId("client-panel");
  await expect(panel).toContainText("Lan Tran");
  await expect(panel.getByTestId("client-care")).toContainText("no strong acetone");
  await expect(panel.getByTestId("timeline")).toBeVisible();
  await expect(page).toHaveURL(/\/clients\?c=c1$/);
  // phone shows only the last 4 digits; owner/manager can Show the full number
  await expect(panel.getByTestId("client-phone")).toHaveText("••0142");
  await expect(panel.getByTestId("client-number")).toHaveText("#48213");
  await panel.getByTestId("phone-show").click();
  await expect(panel.getByTestId("client-phone")).toHaveText("(408) 555-0142");
  await panel.getByTestId("care-note").click();
  await page.getByTestId("note-drawer-input").fill("Sensitive skin: no strong acetone soak. Latex allergy.");
  await page.getByTestId("note-drawer-save").click();
  await expect(panel.getByTestId("client-care")).toContainText("Latex allergy");
  // full page (design B2): private note, KPIs, ‹ Clients back to the list with the panel open
  await panel.getByTestId("open-full").click();
  await expect(page).toHaveURL(/\/clients\/c1$/);
  await expect(page.getByTestId("client-kpis")).toBeVisible();
  await expect(page.getByTestId("client-care").first()).toContainText("Latex allergy");
  if (!phone) await expect(page.getByTestId("client-private")).toContainText("Asked twice for a discount");
  await expect(page.getByTestId("tl-event").first()).toBeVisible();
  await page.goto("/clients/c1?tab=tickets");
  await expect(page.getByTestId("all-photos")).toBeVisible();      // every photo, also ones not tied to a visit
  await expect(page.getByTestId("visit-open")).toContainText("Kim's note");
  await page.getByTestId("note-input").fill("Try a softer pink next time");
  await page.getByTestId("note-save").click();
  await expect(page.getByTestId("visit-open")).toContainText("Try a softer pink next time");

  if (!phone) {
    await page.goto("/clients");
    await page.getByTestId("client-new").click();
    await page.locator("#cn").fill("Anna Kim");
    await page.locator("#cp").fill("4085550199");
    await page.getByTestId("client-save").click();
    await expect(page.getByTestId("client-panel")).toContainText("Anna Kim");
    // a client with no phone: asked to add one, but a ticket still links to them by name
    await page.getByTestId("client-new").click();
    await page.locator("#cn").fill("No Phone");
    await page.getByTestId("client-save").click();
    await expect(page.getByTestId("client-panel")).toContainText("No Phone");
    await expect(page.getByTestId("no-phone")).toBeVisible();
    await page.getByTestId("client-ticket").click();
    await expect(page.getByTestId("client-name")).toHaveText("No Phone");
    await expect(page.getByTestId("no-phone-hint")).toBeVisible();
    await page.goto("/clients");
    // New ticket from a profile opens Checkout with that client on it
    await page.getByTestId("client-search").fill("555-0142");
    await expect(page.getByTestId("client-row")).toHaveCount(1);
    await page.getByTestId("client-row").click();
    await expect(page.getByTestId("client-panel")).toContainText("Lan Tran");
    await page.getByTestId("client-ticket").click();
    await expect(page).toHaveURL(/\/checkout\/[0-9a-f-]{36}(\?from=[^&]+)?$/);
    await expect(page.getByTestId("client-name")).toHaveText("Lan Tran");
  }
  expect(errors).toEqual([]);
});

// Version C test route (/clients-ver-c): table, sort, drawer with the quick look; /clients-ver-d = version D.
test("clients version C: table + profile drawer", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const phone = test.info().project.name === "phone";
  await page.goto("/clients-ver-c");
  await expect(page.getByTestId("client-row")).toHaveCount(6);
  if (phone) {
    await page.getByTestId("client-row").first().click();
    await expect(page).toHaveURL(/\/clients(\/c\d|\?c=c\d)/);
  } else {
    await page.getByTestId("filter-lost").click();
    await expect(page.getByTestId("client-row")).toHaveCount(2);
    await page.getByTestId("filter-all").click();
    await page.getByRole("button", { name: "Name" }).click();
    await expect(page.getByTestId("client-row").first()).toContainText("Jen Park");
    await page.getByTestId("client-search").fill("555-0142");
    await expect(page.getByTestId("client-row")).toHaveCount(1);
    await page.getByTestId("client-row").click();
    const d = page.getByTestId("client-drawer");
    await expect(d).toContainText("#48213");
    await expect(d).toContainText("••0142");
    await expect(d.getByTestId("client-care")).toContainText("acetone");
    await expect(d).toContainText("Almond · short");
    await page.keyboard.press("Escape");
    await expect(d).toHaveCount(0);
  }
  await page.goto("/clients-ver-d");
  await expect(page.getByTestId("client-row").first()).toBeVisible();
  expect(errors).toEqual([]);
});

// Clients table (design "Twenty CRM ideas" frame A): views, chips, sort, columns, care note in the row, footer.
test("clients table: views, filters, sort, columns, care note in the row", async ({ page }) => {
  test.skip(test.info().project.name === "phone", "phone = cards");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/clients");
  const rows = page.getByTestId("client-row");
  await expect(rows).toHaveCount(6);
  await expect(page.getByTestId("clients-foot")).toContainText("showing 6");
  await page.getByTestId("filter-lost").click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId("st-slipping")).toHaveCount(2);
  await page.getByTestId("filter-all").click();
  // + Filter → usual tech Kim → only Kim's regulars; ✕ removes it.
  await page.getByTestId("chip-add").click();
  await page.getByRole("menuitemradio", { name: "Kim" }).click();
  await expect(rows).toHaveCount(2);
  await page.getByTestId("chip-tech").click();
  await expect(rows).toHaveCount(6);
  // Last visit: last 30 days drops the 2 slipping clients.
  await page.getByTestId("chip-last").click();
  await page.getByTestId("last-30").click();
  await expect(page.getByTestId("st-slipping")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(rows).toHaveCount(6);
  // Sort by name, then hide the phone column.
  await page.getByTestId("chip-sort").click();
  await page.getByTestId("sort-name").click();
  await expect(rows.first()).toContainText(/^\d*Jen Park/);
  await page.getByTestId("chip-cols").click();
  await page.getByTestId("col-phone").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-testid=clients-table] th", { hasText: "Phone" })).toHaveCount(0);
  // Care note changed right in the row, then shown in the side panel.
  const jen = rows.filter({ hasText: "Jen Park" });
  await jen.getByTestId("care-cell").click();
  await page.getByTestId("care-input").fill("No cuticle cutting");
  await page.getByTestId("care-input").press("Enter");
  await expect(jen.getByTestId("care-cell")).toHaveText("No cuticle cutting");
  await jen.locator("td").nth(1).click();
  await expect(page.locator(".cpx")).toContainText("No cuticle cutting");
  expect(errors).toEqual([]);
});
