import { expect, test } from "@playwright/test";

// Check-in alerts (Dec 13, test copy = one device): the desk taps Client is here → Kim's phone (tech app) shows
// "Lan Tran checked in" → Got it → the calendar says Kim saw it. Owner picks per role (free) and sees texting as paid;
// each person changes their own in My alerts.
test("check-in alert reaches the tech and the desk sees it was seen", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Lan's sample booking is 9:30 today: pin the clock before it so Kim's Home still shows her as next / in chair
  // (without this the test fails any time after ~10:15 on the runner's clock).
  const nine = new Date();
  nine.setHours(9, 5, 0, 0);
  await page.clock.setFixedTime(nine);
  await page.goto("/calendar");
  const lan = page.locator('[data-testid="cal-block"][data-name="Lan Tran"]');
  await lan.click();
  await page.getByTestId("here-btn").click();
  await expect(page.getByText("Lan Tran checked in · Kim was told")).toBeVisible();
  await lan.click();
  await expect(page.getByTestId("told-line")).toContainText("Kim was told at");
  await expect(page.getByTestId("told-line")).toContainText("not seen yet");

  await page.goto("/t");
  const alert = page.getByTestId("checkin-alert");
  await expect(alert).toContainText("Lan Tran checked in");
  await expect(alert).toContainText("Gel color manicure");
  await expect(page.getByTestId("next-checked-in").or(page.getByTestId("in-chair")).first()).toBeVisible();
  await page.getByTestId("checkin-got").click();
  await expect(page.getByTestId("checkin-alert")).toHaveCount(0);

  await page.goto("/calendar");
  await lan.click();
  await expect(page.getByTestId("told-line")).toContainText("Kim saw the alert");
  expect(errors).toEqual([]);
});

test("owner picks check-in alerts per role; texting shows its price and stays off; each person has My alerts", async ({ page }) => {
  await page.goto("/settings/notifications");
  await expect(page.getByTestId("ci-roles")).toBeVisible();
  const tech = page.getByTestId("ci-role-tech");
  await expect(tech.getByRole("switch").first()).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("ci-cost")).toContainText("Free");
  await expect(page.getByTestId("ci-cost")).toContainText("$18.00 a month");
  await expect(page.getByTestId("ci-plan-app")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("ci-plan-text").click();
  await expect(page.getByTestId("ci-plan-text")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("ci-cost")).toContainText("Nothing is sent or charged");

  await page.goto("/me/alerts");
  await expect(page.getByTestId("my-mine")).toBeVisible();
  await expect(page.getByTestId("my-text")).toContainText("Coming later");
  await expect(page.getByTestId("my-text")).toContainText("The owner asked for this");
  await page.getByTestId("my-mine").getByRole("switch").click();
  await expect(page.getByTestId("my-mine").getByRole("switch")).toHaveAttribute("aria-checked", "false");
});
