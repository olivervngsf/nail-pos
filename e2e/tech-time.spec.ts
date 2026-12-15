import { expect, test } from "@playwright/test";
import { pinDay } from "./tech-helpers";

// Tech phone 2/5 · Trust + time (Dec 14, Oliver): saves on its own (no Update button), Undo for 5 s, same service twice
// asks first and shows ×2, services add their minutes to "Ends ~", − 15 / + 15 never before now, custom names need 2+
// letters. The database side is in supabase/tests/tech_time.sql.

const ends = async (page: import("@playwright/test").Page) => {
  const s = (await page.getByTestId("tk-ends").textContent()) ?? "";
  const m = s.match(/(\d+):(\d+)\s*(AM|PM)/)!;
  return ((Number(m[1]) % 12) + (m[3] === "PM" ? 12 : 0)) * 60 + Number(m[2]);
};

test.beforeEach(async ({ page }) => pinDay(page));

test("adding a service adds its time, Undo takes it back off", async ({ page }) => {
  await page.goto("/t/ticket/demo-ticket");
  await expect(page.getByTestId("tk-time")).toContainText("Next: Mai");
  await expect(page.getByTestId("line-who").first()).toContainText("Desk has it");
  const e0 = await ends(page);
  await page.getByTestId("add-Gel color manicure").click();
  await expect(page.getByTestId("my-lines")).toContainText("Gel color manicure");
  const e1 = await ends(page);
  expect((e1 - e0 + 1440) % 1440).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("my-lines")).not.toContainText("Gel color manicure");
  expect(await ends(page)).toBe(e0);
});

test("same service twice asks first, then shows ×2", async ({ page }) => {
  await page.goto("/t/ticket/demo-ticket");
  const svc = "Gel color manicure";
  await page.getByTestId(`add-${svc}`).click();
  await page.getByTestId(`usual-${svc}`).click();
  await expect(page.getByTestId("dup-ask")).toContainText(`${svc} is already on`);
  await page.getByTestId("dup-no").click();
  await expect(page.getByTestId("my-lines")).not.toContainText("×2");
  await page.getByTestId(`usual-${svc}`).click();
  await page.getByTestId("dup-yes").click();
  await expect(page.getByTestId("my-lines")).toContainText(`${svc} ×2`);
});

test("− 15 / + 15 move the end; − never goes before now; a clash warns", async ({ page }) => {
  await page.goto("/t/ticket/demo-ticket");
  const e0 = await ends(page);
  await page.getByTestId("time-more").click();
  expect((await ends(page) - e0 + 1440) % 1440).toBe(15);
  await page.getByTestId("time-more").click();
  await page.getByTestId("time-more").click();
  await expect(page.getByTestId("tk-next")).toContainText("into Mai");
  for (let i = 0; i < 6; i++) if (await page.getByTestId("time-less").isEnabled()) await page.getByTestId("time-less").click();
  await expect(page.getByTestId("time-less")).toBeDisabled();
});

test("custom name needs 2+ letters", async ({ page }) => {
  await page.goto("/t/ticket/demo-ticket");
  await page.getByTestId("custom-name").fill("1");
  await page.getByTestId("custom-price").fill("3");
  await expect(page.getByTestId("custom-add")).toBeDisabled();
  await expect(page.getByTestId("custom-hint")).toBeVisible();
  await page.getByTestId("custom-name").fill("Gem");
  await expect(page.getByTestId("custom-add")).toBeEnabled();
});
