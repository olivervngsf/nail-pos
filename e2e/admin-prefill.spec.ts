import { expect, test } from "@playwright/test";

// Onboarding part 5: Founder Admin fills hours, menu + team on the salon page before the owner opens the invite.
test("admin fills setup for a salon whose owner hasn't joined", async ({ page }) => {
  await page.goto("/admin/salons/s-vy?tab=setup");
  const body = page.getByTestId("tab-body-setup");
  await expect(body.getByText("Fill in before the invite")).toBeVisible();
  await expect(page.getByTestId("setup-save")).toBeDisabled();
  await expect(body.getByTestId("setup-hours").locator(".su-day")).toHaveCount(7);

  await page.getByTestId("setup-template").click();
  await expect(page.getByTestId("setup-svc").first()).toBeVisible();
  await expect(page.getByTestId("setup-state")).toContainText("Not saved");

  await page.getByTestId("setup-svc").first().click();
  await page.getByTestId("setup-svc-box").getByLabel("Price $").fill("42");
  await page.getByTestId("setup-svc-save").click();
  await expect(page.getByTestId("setup-svc").first()).toContainText("$42");

  await page.getByTestId("setup-name").fill("Kim Le");
  await page.getByTestId("setup-phone").fill("4085550981");
  await expect(page.getByTestId("setup-add")).toHaveText("Add Kim");
  await page.getByTestId("setup-add").click();
  await expect(page.getByTestId("setup-person")).toContainText("Kim Le");

  await page.getByTestId("setup-save").click();
  await expect(page.getByTestId("setup-state")).toContainText("Saved");
  await expect(page.getByTestId("setup-save")).toBeDisabled();
});

test("a salon that finished setup is read only", async ({ page }) => {
  await page.goto("/admin/salons/s-cosmo?tab=setup");
  await expect(page.getByTestId("setup-state")).toContainText("Done");
  await expect(page.getByTestId("setup-save")).toHaveCount(0);
  await expect(page.getByTestId("setup-template")).toHaveCount(0);
});
