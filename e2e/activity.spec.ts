import { expect, test } from "@playwright/test";

// Activity (Dec 15, Oliver picked C: "an activities tab like alerts… any action, all in one place").
// Test copy = sample list on the device; real logins read `my_activity` from the server.
test("desk Activity: menu item with a new count, filters, opening it clears the count", async ({ page }) => {
  await page.goto("/checkout");
  const link = page.locator(".rail a[href='/activity']");
  await expect(link).toBeVisible();
  await expect(link.getByTestId("activity-badge")).toHaveText("9");
  await link.click();
  await expect(page.getByTestId("activity-page")).toBeVisible();
  await expect(page.getByTestId("feed-row")).toHaveCount(9);
  // Clearer rows: "Needs you" box on top = Trang, Ready to pay, $55.00, Charge button straight to pay; then Mai, here today.
  await expect(page.getByTestId("feed-needbox").getByTestId("feed-row")).toHaveCount(2);
  await expect(page.getByTestId("feed-needs").locator(".feed-n")).toHaveText("2");
  const need = page.getByTestId("feed-needbox").getByTestId("feed-row").first();
  await expect(need).toContainText("Trang");
  await expect(need).toContainText("Ready to pay");
  await expect(need).toContainText("$55.00");
  await expect(need).toHaveAttribute("data-kind", "fin");
  await expect(need.getByTestId("feed-act-charge")).toHaveAttribute("href", /\/checkout\/demo-t12\?pay=1/);
  // Each kind has its own icon: person = checked in, ticket = finished, $ = paid, calendar = booking, ✕ = cancel, ! = owner alert.
  await expect(page.locator("[data-testid=feed-row][data-kind=here] .ev.ev-here")).toHaveCount(2);
  await expect(page.locator("[data-testid=feed-row][data-kind=here]").getByTestId("feed-act-seat")).toHaveCount(1);
  // Yesterday's check-in nobody started = history: no Seat, says so (Dec 17, Oliver).
  const old = page.locator("[data-testid=feed-row][data-kind=here]", { hasText: "Ngoc" });
  await expect(old).toContainText("Didn't start");
  await expect(old.locator("a.btn")).toHaveCount(0);
  // One visit = one row: Thao's check-in, finish and payment are ONE paid row with its steps.
  const thu = page.getByTestId("feed-row").filter({ has: page.locator(".feed-who", { hasText: /^Thao$/ }) });
  await expect(thu).toHaveCount(1);
  await expect(thu).toContainText(/Here .+ → Finished .+ → Paid/);
  await expect(page.locator("[data-testid=feed-row][data-kind=cxl]")).toHaveCount(1);
  await expect(page.locator("[data-testid=feed-row][data-kind=warn]")).toHaveCount(1);
  // Moved booking: calendar → icon, old → new time, tech change, "Client changed it".
  const mv = page.locator("[data-testid=feed-row][data-kind=move]");
  await expect(mv).toHaveCount(1);
  await expect(mv).toContainText("Moved");
  await expect(mv).toContainText("Kim → Linh");
  await expect(mv).toContainText("Client changed it");
  await page.getByTestId("feed-money").click();
  await expect(page.getByTestId("feed-row")).toHaveCount(1);
  // Seen after a moment: the menu count goes away.
  await expect(link.getByTestId("activity-badge")).toHaveCount(0, { timeout: 5000 });
});

test("tech Activity tab: own things only, no owner alerts", async ({ page }) => {
  await page.goto("/t");
  await page.getByTestId("tab-activity").click();
  await expect(page.getByTestId("activity-page")).toBeVisible();
  await expect(page.getByTestId("feed-system")).toHaveCount(0);
  // Trang's booking, check-in, "you finished" and payment = ONE row; yesterday's Ngoc stays as history: 6 rows.
  await expect(page.getByTestId("feed-row")).toHaveCount(6);
  await expect(page.getByTestId("feed-needs").locator(".feed-n")).toHaveText("1");
  await expect(page.locator("[data-testid=feed-row][data-kind=move]")).toContainText("Moved");
  const here = page.locator("[data-testid=feed-row][data-kind=here]");
  await expect(here.getByTestId("feed-act-start")).toHaveCount(1); // only Mai, here today
  const old = page.locator("[data-testid=feed-row][data-kind=here]", { hasText: "Ngoc" });
  await expect(old).toContainText("Didn't start");
  await expect(old.getByTestId("feed-act-start")).toHaveCount(0);
  await expect(page.locator("[data-testid=feed-row][data-kind=paid]")).toContainText(/Booked .+ → Here .+ → Finished .+ → Paid/);
  // "Needs me" = only what still needs me.
  await page.getByTestId("feed-needs").click();
  await expect(page.getByTestId("feed-row")).toHaveCount(1);
  await expect(page.getByTestId("feed-row")).toContainText("Mai");
});
