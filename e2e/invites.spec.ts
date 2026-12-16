import { expect, test } from "@playwright/test";

// Invite-only salons (test copy): type a code → see the salon → sign in to join; admin makes a salon + invite.
test("invite code screen: wrong length, then a code opens the invite", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/invite");
  await page.getByTestId("invite-code").fill("abc");
  await page.getByTestId("invite-check").click();
  await expect(page.getByText("8 letters and numbers, like")).toBeVisible();
  await page.getByTestId("invite-code").fill("abcd2345");
  await expect(page.getByTestId("invite-code")).toHaveValue("ABCD-2345");
  await page.getByTestId("invite-check").click();
  await expect(page.getByTestId("invite-title")).toContainText("Hi Lan");
  await page.getByTestId("invite-join").click();
  await expect(page).toHaveURL(/\/login\?invite=ABCD2345/);
  expect(errors).toEqual([]);
});

test("invite carries the facts: code only, then setup starts filled in", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/invite/ABCD-2345");
  await page.getByTestId("invite-join").click();
  // phone known from the invite: the code was already sent, only the code is left to type
  await expect(page.getByText("Enter the 6-digit code")).toBeVisible();
  await expect(page.getByText("(408) 555-0110")).toBeVisible();
  await page.getByLabel("6-digit code").fill("123456");
  await page.getByRole("button", { name: /verify|sign in|continue/i }).first().click();
  await expect(page).toHaveURL(/\/setup\?from=invite/);
  await expect(page.getByTestId("from-invite")).toBeVisible();
  // filled facts are quiet rows; tap one to fix it
  await expect(page.getByTestId("fact-salonName")).toContainText("Lotus Nails");
  await expect(page.getByTestId("fact-address")).toContainText("1550 S Bascom Ave");
  await expect(page.getByTestId("fact-hours")).toContainText("Mon–Sat 9:00 AM–7:00 PM");
  await page.getByTestId("fact-salonName").click();
  await expect(page.locator("#salonName")).toBeFocused();
  await page.locator("#salonName").fill("Lotus Nails & Spa");
  await page.locator("#salonName").press("Enter");
  await expect(page.getByTestId("fact-salonName")).toContainText("Lotus Nails & Spa");
  await expect(page.getByRole("button", { name: /Looks right/ })).toBeEnabled();
  expect(errors).toEqual([]);
});

test("invite link opens straight on the salon", async ({ page }) => {
  await page.goto("/invite/ABCD-2345");
  await expect(page.getByTestId("invite-title")).toContainText("Hi Lan");
});
