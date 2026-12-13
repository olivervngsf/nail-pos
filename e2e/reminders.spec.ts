import { expect, test } from "@playwright/test";

// Test copy (no Supabase env): owner picks reminder times + test mode; the plan line says what a client gets.
test("booking reminders: pick times, test mode, saves on tap", async ({ page }) => {
  await page.goto("/settings/reminders");
  await expect(page.getByTestId("rem-plan")).toHaveText("Clients get a confirmation right away, then a reminder 24h before and 2h before.");
  await page.getByRole("group", { name: "1st reminder" }).getByRole("button", { name: "48h", exact: true }).click();
  await page.getByRole("switch", { name: "Test reminders" }).click();
  await expect(page.getByTestId("rem-plan")).toContainText("48h before and 2h before");
  await expect(page.getByTestId("rem-plan")).toContainText("3 minutes after booking");
  await expect(page.getByTestId("saved-flash")).toHaveText("Saved");
  await expect(page.getByTestId("rem-save")).toHaveCount(0);
  await expect(page.getByTestId("reminders")).toContainText("On until");
});
