import { expect, test } from "@playwright/test";

// Test version (NEXT_PUBLIC_SMS_LOGIN unset): any 6 digits sign in.
test("owner sets up a salon in 3 steps, and it survives a reload", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/setup");
  await page.fill("#on", "Mai Nguyen");
  await page.fill("#ph", "4085550110");
  await page.getByRole("button", { name: "Text me a code" }).click();
  await page.getByRole("button", { name: "Fill test code" }).click();
  await page.getByRole("button", { name: "Verify" }).click();

  const next = page.getByTestId("setup-next");
  // The main button says what's missing (never a grey button without a reason)
  await expect(next).toHaveText("Add the salon name");
  await expect(next).toBeDisabled();
  await page.fill("#salonName", "Mai Nails");
  // No ZIP = can't go on (card readers + texting registration need the full address)
  await page.fill("#address", "1550 S Bascom Ave, Campbell");
  await expect(next).toHaveText("Add street, city and ZIP");
  await page.fill("#address", "1550 S Bascom Ave, Campbell, CA 95008");
  await expect(page.getByTestId("setup-address-check")).toContainText("95008");
  await expect(page.locator(".sw-menu .st")).toHaveCount(3); // Your salon · Menu · Team
  await expect(page.getByTestId("setup-stepof")).toHaveText("· Step 1 of 3");
  await next.click(); // Next: menu
  await expect(next).toHaveText("Use the template");
  await next.click();
  await expect(page.getByText("Check your menu")).toBeVisible();
  await expect(next).toHaveText(/Next: team · \d+ services/);
  // Add a service: small box, group picked from the list, button says what's missing, lands in its group
  await page.getByTestId("svc-add").click();
  const box = page.getByTestId("svc-add-box");
  await expect(box.getByTestId("svc-add-save")).toHaveText("Add the service name");
  await box.locator("#sg").selectOption("Pedicures");
  await box.locator("#sn").fill("Jelly Pedicure");
  await box.getByRole("radio", { name: "45" }).click();
  await box.locator("#sp").fill("55");
  await box.getByTestId("svc-add-save").click();
  await expect(page.getByText("Jelly Pedicure added to Pedicures")).toBeVisible();
  await next.click();

  // Team: name + mobile → Add → a chip
  await expect(next).toHaveText("Finish · invite later");
  await page.getByTestId("team-add").click();
  await page.getByTestId("team-save").click(); // nothing typed yet: says what's missing
  await expect(page.getByText("Add their name")).toBeVisible();
  await page.fill("#en", "Linh Tran");
  await page.fill("#ep", "4085550177");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("team-chip")).toContainText("Linh Tran");
  await expect(page.getByTestId("team-chip")).toContainText("Tech · ••0177");
  await expect(next).toHaveText("Send 1 invite · Finish");
  // Tap the chip: change role, then remove + undo
  await page.getByTestId("team-chip").click();
  const dlg = page.getByTestId("team-edit");
  await dlg.getByRole("button", { name: "Front desk" }).click();
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("team-chip")).toHaveText(/Front desk/);
  await page.getByTestId("team-chip").click();
  await page.getByTestId("team-edit").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("team-chip")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("team-chip")).toHaveCount(1);
  await next.click();

  // Set up: the salon is open; the checklist shows 1 of 10 done, each row opens its real Settings page,
  // and "Open Today" stays the only main button (no second dark "Next" here)
  await expect(page.getByRole("heading", { name: "Mai Nails is set up" })).toBeVisible();
  const list = page.getByTestId("setup-checklist");
  await expect(list.getByTestId("checklist-count")).toHaveText("1 of 10 done");
  await expect(list.getByTestId("check-salon")).toHaveAttribute("data-done", "1");
  await expect(list.getByTestId("check-team")).toContainText("0 of 1 joined");
  await expect(list.getByTestId("check-payments")).toHaveAttribute("href", "/settings/payments");
  await expect(list.getByTestId("check-reader")).toHaveAttribute("href", "/settings/reader");
  await expect(list.getByTestId("check-ticket")).toHaveAttribute("href", "/checkout?practice=1&from=%2Ftoday");
  await expect(list.getByTestId("checklist-next")).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Mai Nails is set up" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("salon info: closing before opening says what to fix on the button", async ({ page }) => {
  await page.goto("/setup");
  await page.fill("#ph", "4085550110");
  await page.getByRole("button", { name: "Text me a code" }).click();
  await page.getByRole("button", { name: "Fill test code" }).click();
  await page.getByRole("button", { name: "Verify" }).click();
  await page.fill("#salonName", "Mai Nails");
  await page.fill("#address", "1550 S Bascom Ave, Campbell, CA 95008");
  await page.getByTestId("fact-hours").click(); // hours = one summary line until opened
  // Closing list only offers times after opening (short scroll list, not the browser's whole-screen list).
  await page.getByLabel("Mon closes").click();
  const list = page.getByRole("listbox", { name: "Mon closes" });
  await expect(list.getByRole("option", { name: "8:00 AM", exact: true })).toHaveCount(0);
  expect((await list.boundingBox())!.height).toBeLessThan(400);
  await page.keyboard.press("Escape");
  // Moving opening past closing still shows the error.
  await page.getByLabel("Mon opens").click();
  await page.getByRole("option", { name: "10:00 PM", exact: true }).click();
  await expect(page.getByText("Closes before it opens")).toBeVisible();
  await expect(page.getByTestId("setup-next")).toHaveText("Fix Mon hours");
  await expect(page.getByTestId("setup-next")).toBeDisabled();
});

test("staff joins in Vietnamese, weak PIN refused, then clocks in", async ({ page }) => {
  await page.goto("/join/TEST1?n=Linh%20Tran&r=Tech&s=Mai%20Nails&o=Mai");
  await page.getByRole("button", { name: "Yes, this is me" }).click();
  await page.getByRole("button", { name: "Tiếng Việt" }).click();
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  for (const k of "123456") await page.locator(".key", { hasText: new RegExp(`^${k}$`) }).click();
  await expect(page.getByText("Dễ đoán quá. Thử số khác.")).toBeVisible();
  for (const pass of [0, 1]) {
    for (const k of "258013") await page.locator(".key", { hasText: new RegExp(`^${k}$`) }).click();
    if (pass === 0) await expect(page.getByText("Nhập lại")).toBeVisible();
  }
  await page.getByRole("button", { name: "Bỏ qua" }).click();
  await page.getByRole("button", { name: "Mở trang chính" }).click();
  await page.getByRole("button", { name: "Chấm công vào" }).click();
  await expect(page.getByText("Đã chấm công")).toBeVisible();
});

test("setup wizard has its layout (side steps on desktop, top bar on phone)", async ({ page }, info) => {
  await page.goto("/setup");
  await page.fill("#ph", "4085550110");
  await page.getByRole("button", { name: "Text me a code" }).click();
  await page.getByRole("button", { name: "Fill test code" }).click();
  await page.getByRole("button", { name: "Verify" }).click();
  // Same window as Settings: menu column on computers, step strip + pinned main button on phones
  await expect(page.getByRole("dialog")).toBeVisible();
  const go = page.getByTestId("setup-next");
  if (info.project.name === "desktop") {
    await expect(page.locator(".sw-win")).toHaveCSS("display", "grid");
    await expect(page.locator(".sw-menu .st.on")).toHaveCSS("font-weight", "500");
    await expect(go).toHaveCSS("position", "static");
  } else {
    await expect(page.locator(".sw-menu")).toHaveCSS("flex-direction", "row");
    await expect(go).toHaveCSS("position", "absolute");
  }
});

test("owner can set up in Vietnamese", async ({ page }) => {
  await page.goto("/setup");
  await page.getByRole("button", { name: "Tiếng Việt" }).click();
  await expect(page.getByLabel("Tên của bạn")).toBeVisible();
  await page.fill("#ph", "4085550110");
  await page.getByRole("button", { name: "Text me a code" }).click();
  await page.getByRole("button", { name: "Fill test code" }).click();
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByTestId("setup-next")).toHaveText("Thêm tên tiệm");
  await expect(page.getByTestId("setup-stepof")).toHaveText("· Bước 1/3");
  await expect(page.locator(".sw-menu .st.on")).toContainText("Tiệm của bạn");
});

test("menu check on a phone = one row per service, nothing scrolls sideways", async ({ page }, info) => {
  test.skip(info.project.name === "desktop", "phone layout");
  await page.goto("/setup");
  await page.fill("#ph", "4085550110");
  await page.getByRole("button", { name: "Text me a code" }).click();
  await page.getByRole("button", { name: "Fill test code" }).click();
  await page.getByRole("button", { name: "Verify" }).click();
  await page.fill("#salonName", "Mai Nails");
  await page.fill("#address", "1550 S Bascom Ave, Campbell, CA 95008");
  await page.getByTestId("setup-next").click();
  await page.getByTestId("setup-next").click(); // Use the template
  await expect(page.getByTestId("menu-rows")).toBeVisible();
  await expect(page.locator(".svc-wide")).toBeHidden();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(wide).toBeLessThanOrEqual(1);
});

// Dec 16, Oliver: "Set up your salon" on sign-in opened "Lotus is set up" (this browser's old setup copy).
test("set up your salon from sign-in starts fresh, never an old salon", async ({ page }) => {
  await page.goto("/setup");
  await page.evaluate(() => localStorage.setItem("nailpos.setup.v1", JSON.stringify({ stage: "wizard", step: 3, salonName: "Lotus", menu: [], staff: [] })));
  await page.goto("/login");
  await page.getByTestId("new-salon").click();
  await expect(page).toHaveURL(/\/setup/);
  await expect(page.locator("#on")).toBeVisible(); // owner name = the first sign-up field
  await expect(page.getByText("Lotus is set up")).toHaveCount(0);
});
