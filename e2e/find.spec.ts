import { expect, test } from "@playwright/test";

// Find anything (design "Twenty CRM ideas" frame D): Ctrl/⌘ K or the top bar button, clients + actions, keyboard.
test("find anything: Ctrl K, client, actions, keyboard", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const phone = test.info().project.name === "phone";
  await page.goto("/calendar");
  await expect(page.getByTestId("find-open")).toBeVisible();
  if (phone) await page.getByTestId("find-open").click();
  else await page.keyboard.press("Control+k");
  const box = page.getByTestId("find-box");
  await expect(box).toBeVisible();
  await expect(page.getByTestId("find-input")).toBeFocused();
  // Empty = a few things to do.
  await expect(box.getByTestId("find-item").first()).toContainText("New ticket");
  await page.getByTestId("find-input").fill("mai");
  await expect(box).toContainText("Mai Pham");
  await expect(box).toContainText("New ticket for Mai Pham");
  await expect(box).toContainText("Book Mai Pham again");
  // Esc closes; Enter on the first row opens the client.
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  await page.getByTestId("find-open").click();
  await page.getByTestId("find-input").fill("mai");
  await expect(box).toContainText("New ticket for Mai Pham"); // the client list has come back
  await expect(box.locator("[aria-selected=true]")).toContainText("#85120");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/clients\?c=c4/);
  await expect(page.locator(".cpx")).toContainText("Mai Pham");
  // A command by words: front desk doesn't get Close day, does get the calendar.
  await page.getByTestId("find-open").click();
  await page.getByTestId("find-input").fill("close day");
  await expect(box).toContainText("Nothing found");
  await page.getByTestId("find-input").fill("calendar");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/calendar/);
  expect(errors).toEqual([]);
});

test("find anything is not on the tech app or client pages", async ({ page }) => {
  await page.goto("/t");
  await expect(page.locator("body")).toBeVisible();
  await expect(page.getByTestId("find-open")).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await expect(page.getByTestId("find-box")).toHaveCount(0);
});
