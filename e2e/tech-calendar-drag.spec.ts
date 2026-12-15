import { expect, test } from "@playwright/test";
import { pinDay } from "./tech-helpers";

// Tech phone 6 (Dec 14, Oliver: "click, drag and drop to book things … same as owner's"): My calendar works like the
// desk calendar, and New booking is the same shared panel (steps, read back, one Book button).

const gridY = async (page: import("@playwright/test").Page, label: string) => {
  const hr = page.locator(".tc-hr", { hasText: new RegExp(`^${label}$`) });
  const box = (await hr.boundingBox())!;
  return box.y;
};

test("tap empty time → booking panel at that time; past time says so", async ({ page }) => {
  await pinDay(page);
  await page.goto("/t/schedule");
  await page.getByRole("button", { name: "After", exact: true }).click();
  const grid = page.getByTestId("my-day");
  const g = (await grid.boundingBox())!;
  await page.mouse.click(g.x + g.width - 40, (await gridY(page, "11 AM")) + 10);
  await expect(page.getByTestId("bk-stepper")).toBeVisible();
  await expect(page.getByTestId("book-time")).toHaveValue("11:00 AM");
  // Only my clients, never the salon list; + New client = phone + name.
  await expect(page.getByTestId("tb-client").first()).toContainText("••");
  await page.getByTestId("tb-new").click();
  await page.getByTestId("book-phone").fill("4085550199");
  await page.getByTestId("book-name").fill("Nina Ho");
  await page.getByTestId("book-q").fill("gel");
  await page.getByTestId("book-svc").first().click();
  // Custom service = this booking only (no Save to the menu on the tech phone) + a note.
  await page.getByTestId("cx-open").click();
  await expect(page.getByTestId("cx-save")).toHaveCount(0);
  await page.getByTestId("cx-name").fill("Chrome tips");
  await page.getByTestId("cx-price").fill("18");
  await page.getByLabel("Minutes (30)").fill("20");
  await page.getByTestId("cx-add").click();
  await page.locator(".bk-more").click();
  await page.getByTestId("book-note").fill("Bring her own polish");
  // Narrow screens keep the read-back in the total-bar sheet.
  if (!(await page.getByTestId("rb-who").isVisible())) await page.getByTestId("bk-sum").click();
  await expect(page.getByTestId("rb-who")).toContainText("You (");
  if (await page.getByTestId("bk-peek").isVisible()) await page.getByTestId("bk-sum").click();
  await page.getByTestId("book-save").click();
  await expect(page.getByText("Booked Nina · ")).toBeVisible();
  const nina = page.getByTestId("my-appt").filter({ hasText: "Nina Ho" });
  await expect(nina).toBeVisible();
  await nina.click();
  await expect(page.getByTestId("appt-detail")).toContainText("Chrome tips");
  await expect(page.getByTestId("appt-detail")).toContainText("Bring her own polish");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Today", exact: true }).click();
  await page.mouse.click(g.x + g.width - 40, (await gridY(page, "9 AM")) + 10);
  await expect(page.getByText("That time has passed. Pick a time from now on.")).toBeVisible();
  await expect(page.getByTestId("bk-stepper")).toHaveCount(0);
});

test("drag my own booking to move it, grip to stretch it, Undo puts it back", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "mouse drag; touch screens hold then drag");
  await pinDay(page, 8); // Lan Tran 9:30 AM is still to come
  await page.goto("/t/schedule");
  const lan = page.getByTestId("my-appt").filter({ hasText: "Lan Tran" });
  await expect(lan).toHaveClass(/can-move/);
  const b = (await lan.boundingBox())!;
  const startText = (await lan.locator(".m").textContent())!.split(" · ")[0];
  // Move down 1 hour (64px).
  await page.mouse.move(b.x + 40, b.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 40, b.y + 40, { steps: 4 });
  await page.mouse.move(b.x + 40, b.y + 42, { steps: 4 }); // +30 min
  await page.mouse.up();
  await expect(page.getByText("Moved Lan to 10:00 AM")).toBeVisible();
  await expect(lan.locator(".m")).not.toContainText(startText);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(lan.locator(".m")).toContainText(startText);

  // Stretch 30 min by the bottom grip.
  const grip = lan.getByTestId("tc-grip");
  const gb = (await grip.boundingBox())!;
  await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2);
  await page.mouse.down();
  await page.mouse.move(gb.x + gb.width / 2, gb.y + 34, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByText("Lan now ends 10:45 AM")).toBeVisible();
});

test("a plain tap opens a booking; past ones never move", async ({ page }) => {
  await pinDay(page);
  await page.goto("/t/schedule");
  const lan = page.getByTestId("my-appt").filter({ hasText: "Lan Tran" });
  await expect(lan).not.toHaveClass(/can-move/);
  await lan.click();
  await expect(page.getByTestId("appt-detail")).toBeVisible();
});
