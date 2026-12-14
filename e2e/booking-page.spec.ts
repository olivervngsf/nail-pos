import { expect, test } from "@playwright/test";

const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// Booking page (test copy, slug "demo"): a client books from Instagram with no account → lands on the calendar;
// that time is gone for the next client (no double booking). Kiosk check-in joins the line; tech books on her phone
// + undo; owner settings show bookings by source.
test("booking page → calendar, no double booking, kiosk, staff phone, settings", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const bookKim = async () => {
    await page.goto("/demo?src=instagram");
    await page.getByTestId("book-me").click();
    await page.getByTestId("svc").first().click();
    await page.getByTestId("next").click();
    await page.getByTestId("staff").nth(1).click();     // Kim
    await page.getByTestId("next").click();
    await page.locator(".bw-day").nth(1).click();        // tomorrow (or the next open day)
    await expect(page.getByTestId("slot").first()).toBeVisible();
    return (await page.getByTestId("slot").first().textContent())!;
  };

  const first = await bookKim();
  await page.getByTestId("slot").first().click();
  await page.getByTestId("next").click();
  await page.locator("#bw-phone").fill("4085550142");
  await expect(page.getByText("Welcome back, Lan")).toBeVisible();
  await expect(page.locator("#bw-name")).toHaveValue("Lan");
  await page.locator("#bw-name").fill("Lan Tran");
  await page.getByTestId("next").click();
  await expect(page.getByTestId("booked")).toContainText("with Kim");

  // Same time with Kim is gone for the next client.
  const again = await bookKim();
  expect(again).not.toBe(first);

  // On the calendar with its source.
  await page.goto(`/calendar?view=day&d=${tomorrow()}`);
  const block = page.locator('[data-testid="cal-block"][data-name="Lan Tran"]');
  await expect(block).toBeVisible();
  await block.click();
  await expect(page.getByRole("dialog").getByText("Online", { exact: true }).first()).toBeVisible();

  // Kiosk: walk-in checks in → in line; welcome shows 1 ahead.
  await page.goto("/kiosk");
  await page.getByTestId("ki-start").click();
  for (const d of "4085550199") await page.locator(".ki-keys .key", { hasText: new RegExp(`^${d}$`) }).click();
  await page.getByTestId("ki-phone-ok").click();
  await page.getByTestId("ki-name").fill("Bao");
  await page.getByTestId("ki-tile").first().click();
  await page.getByTestId("ki-checkin").click();
  await expect(page.getByTestId("ki-done")).toContainText("B1");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("ki-wait")).toContainText("1 ahead");

  // Tech books a regular into her own free time, then undoes it.
  await page.goto("/t/book");
  await page.getByTestId("sb-start").click();
  await page.getByTestId("sb-regular").first().click();
  await page.getByTestId("sb-svc").first().click();
  await page.getByTestId("sb-next").click();
  await page.locator(".bw-day").nth(1).click();
  await page.getByTestId("sb-slot").first().click();
  await page.getByTestId("sb-next").click();
  await page.getByTestId("sb-book").click();
  await expect(page.getByTestId("sb-done")).toBeVisible();
  await page.getByRole("button", { name: "Back to my day" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Booking undone")).toBeVisible();

  // Owner settings: link is live, bookings by source include the page + kiosk.
  await page.goto("/settings/booking-page");
  await expect(page.getByTestId("bp-state")).toContainText("/demo");
  await expect(page.getByTestId("bp-source").filter({ hasText: "Online" })).toBeVisible();
  await expect(page.getByTestId("bp-source").filter({ hasText: "Walk-in" })).toBeVisible();

  expect(errors).toEqual([]);
});

test("booking page settings: Show Book on Google drawer", async ({ page }) => {
  await page.goto("/settings/booking-page");
  await page.getByTestId("bp-google").click();
  const d = page.getByTestId("google-setup");
  await expect(d).toBeVisible();
  await expect(page.getByTestId("g-link")).toContainText("/demo?src=google");
  await expect(page.getByTestId("g-open")).toHaveAttribute("href", "https://business.google.com/");
  await expect(page.getByTestId("g-state")).toBeVisible();
  await page.getByTestId("g-done").click();
  await expect(d).toBeHidden();
});

// Group booking (Dec 12, Oliver: "why can't I confirm"): a guest with no service never leaves a silent grey button.
// Continue names who still needs one and jumps there; the guest's name never lands in the search box; the cart lists
// every guest, "No service yet" for the empty ones.
test("group booking says who still needs a service", async ({ page }) => {
  await page.goto("/demo");
  await page.getByTestId("book-group").click();
  await page.getByTestId("svc").first().click();                 // Me
  await page.getByTestId("guest-tab").nth(1).click();
  await page.getByTestId("guest-name").fill("Mai");
  await expect(page.getByTestId("svc-search")).toHaveValue("");
  await page.getByTestId("svc").nth(1).click();                  // Mai
  await page.getByTestId("add-guest").click();
  await page.getByTestId("guest-name").fill("Tam");
  await expect(page.getByTestId("svc-search")).toHaveValue("");

  await expect(page.getByTestId("cart-guest")).toHaveCount(3);
  await expect(page.getByTestId("cart-guest").nth(2)).toContainText("No service yet");
  const next = page.getByTestId("next");
  await expect(next).toBeEnabled();
  await expect(next).toHaveText("Pick a service for Tam");

  await page.getByTestId("guest-tab").first().click();           // move away, Continue brings us back to Tam
  await next.click();
  await expect(page.getByTestId("guest-name")).toHaveValue("Tam");
  await page.getByTestId("svc").nth(2).click();
  await expect(next).toHaveText("Continue");
  await next.click();
  await expect(page.getByTestId("staff").first()).toBeVisible();

  // One tech per guest: Kim picked for Me can't be picked for Mai too.
  await page.getByTestId("staff").nth(1).click();                    // Me → Kim
  await expect(page.getByTestId("staff-taken").first()).toContainText("with Me");
  await expect(page.getByTestId("staff").nth(5)).toBeDisabled();     // Mai's Kim
  await next.click();

  // Day strip pages back and forward; the cart shows the time on top once picked.
  await expect(page.getByTestId("days-back")).toBeDisabled();
  await page.getByTestId("days-next").click();
  await expect(page.getByTestId("days-back")).toBeEnabled();
  await page.getByTestId("days-back").click();
  await page.locator(".bw-day").nth(1).click();
  await page.getByTestId("slot").first().click();
  if ((page.viewportSize()?.width ?? 0) >= 900) await expect(page.getByTestId("cart-when")).toBeVisible();   // phones show the total bar only
  await next.click();

  // Book stays grey until the details are there, and says what's missing.
  await expect(page.getByTestId("next-why")).toHaveText("Add a cell phone or email");
  await page.locator("#bw-phone").fill("4085550199");
  await expect(page.getByTestId("next-why")).toHaveText("Add your name");
});

test("group booking: same as me copies the services", async ({ page }) => {
  await page.goto("/demo");
  await page.getByTestId("book-group").click();
  await page.getByTestId("svc").first().click();
  await page.getByTestId("guest-tab").nth(1).click();
  await page.getByTestId("same-as-me").click();
  await expect(page.getByTestId("svc").first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("next")).toHaveText("Continue");
});

// Going back (Dec 12, Oliver): done steps on top are tappable, and the browser's Back goes one step back.
test("booking page: go back by step name or browser Back", async ({ page }) => {
  await page.goto("/demo");
  await page.getByTestId("book-me").click();
  await page.getByTestId("svc").first().click();
  await page.getByTestId("next").click();                 // → Nail tech
  await page.getByTestId("next").click();                 // → Time
  await expect(page.locator(".bw-day").first()).toBeVisible();
  await page.goBack();                                    // browser Back → Nail tech
  await expect(page.getByTestId("staff").first()).toBeVisible();
  await page.getByTestId("step-services").click();        // tap "Services" on top
  await expect(page.getByTestId("svc").first()).toHaveAttribute("aria-pressed", "true");   // picks kept
  await page.goBack();                                    // Services → start
  await expect(page.getByTestId("book-me")).toBeVisible();
});
