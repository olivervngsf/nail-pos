import { expect, test } from "@playwright/test";

// Test copy (no Supabase env): the route answers ok + demo, nothing is saved. Runs on desktop + phone.
test("waitlist has a Sign in link to /login", async ({ page }) => {
  await page.goto("/waitlist");
  await expect(page.getByTestId("wl-signin")).toHaveAttribute("href", "/login");
});

test("waitlist: bad email says why, join shows on the list + techs question, no sideways scroll", async ({ page }) => {
  await page.goto("/waitlist?src=instagram");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("made by salon people");
  await expect(page.getByText("“Where did my tip go?”")).toBeVisible();
  const top = page.getByTestId("wl-form-top");
  await top.getByTestId("wl-email").fill("not-an-email");
  await top.getByTestId("wl-join").click();
  await expect(top.getByRole("alert")).toContainText("full email");
  await top.getByTestId("wl-email").fill("Lan@LotusNails.com");
  await top.getByTestId("wl-role").selectOption("owner");
  await top.getByTestId("wl-join").click();
  await expect(page.getByTestId("wl-ok-top")).toContainText("You're on the list");
  await expect(page.getByTestId("wl-ok-end")).toContainText("You're on the list");
  await page.getByRole("button", { name: "5–10" }).click();
  await expect(page.getByText("Thanks, saved.")).toBeVisible();
  const w = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(w).toBeLessThanOrEqual(0);
});

test("waitlist: confirm link says confirmed", async ({ page }) => {
  await page.goto(`/waitlist?confirm=${"a".repeat(32)}`);
  await expect(page.getByTestId("wl-confirm")).toContainText("Email confirmed");
});

test("admin waitlist: sample list + filter", async ({ page }) => {
  await page.goto("/admin/waitlist");
  await expect(page.getByTestId("admin-waitlist")).toContainText("2 joined · 1 confirmed their email · 1 new");
  await page.getByRole("button", { name: "Confirmed", exact: true }).click();
  await expect(page.getByTestId("admin-waitlist")).not.toContainText("kim.tech@example.com");
});

test("admin waitlist: set status, note, remove", async ({ page }) => {
  await page.goto("/admin/waitlist");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(page.getByTestId("wl-row")).toHaveCount(1);
  await page.getByTestId("wl-row").first().click();
  await page.getByTestId("wl-st-demo").click();
  await page.getByTestId("wl-note").fill("Visit Friday");
  await page.getByTestId("wl-add-note").click();
  await expect(page.getByTestId("wl-log")).toContainText("Visit Friday");
  await expect(page.getByTestId("wl-log")).toContainText("Status → Demo booked");
  await expect(page.getByTestId("wl-log")).toContainText("Joined the waitlist");
  await expect(page.getByTestId("wl-note")).toHaveValue("");
  await page.getByTestId("wl-done").click();
  await expect(page.getByTestId("admin-waitlist")).toContainText("Nobody new");
  await page.getByRole("button", { name: "Everyone", exact: true }).click();
  await expect(page.getByTestId("admin-waitlist")).toContainText("Visit Friday");
  await expect(page.getByTestId("admin-waitlist")).toContainText("Demo booked");
  await page.getByTestId("wl-row").first().click();
  await page.getByTestId("wl-remove").click();
  await page.getByTestId("wl-remove-yes").click();
  await expect(page.getByTestId("admin-waitlist")).not.toContainText("lan@lotusnails.example");
});
