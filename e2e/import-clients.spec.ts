import { expect, test } from "@playwright/test";

// Test copy (no Supabase env, signed in as the owner): Settings → Import clients reads a Square CSV on the device,
// guesses the columns, says honestly what can't come in, imports, then offers Undo. Nothing is saved in the test copy.
const SQUARE = [
  "Reference ID,First Name,Last Name,Email Address,Phone Number,Nickname,Birthday,Memo",
  ",Mai,Tran,mai@example.com,(408) 555-0123,Maimai,1990-05-14,Likes almond",
  ",Rosa,Diaz,,+1 408-555-0199,,0000-12-02,",
  ",Mai,Tran,,408.555.0123,,,",
  ",,,,12,,,",
  ",Kim,Le,,555-0100,,,",
].join("\n");

test("import clients: Square CSV → check → import → undo", async ({ page }) => {
  await page.goto("/settings/import-clients");
  const box = page.getByTestId("import-clients");
  await expect(box).toContainText("Bring your client list from Square, Vagaro or any spreadsheet");
  await page.getByTestId("import-file").setInputFiles({ name: "customers.csv", mimeType: "text/csv", buffer: Buffer.from(SQUARE) });

  await expect(page.getByTestId("import-name")).toHaveText("customers.csv");
  await expect(page.getByTestId("fact-ready")).toHaveText("3 clients to import");
  await expect(page.getByTestId("fact-skip")).toContainText("1");
  await expect(page.getByTestId("map-first")).toHaveValue("1");
  await expect(page.getByTestId("map-phone")).toHaveValue("4");
  await expect(page.getByTestId("import-preview")).toContainText("Mai Tran");
  await expect(box).toContainText("Text permission isn't copied");

  await page.getByTestId("import-go").click();
  await expect(page.getByTestId("import-done")).toContainText("3 clients imported");
  await expect(page.getByTestId("res-added")).toHaveText("3");
  await expect(page.getByTestId("res-skipped")).toHaveText("1");
  await expect(page.getByTestId("open-clients")).toHaveAttribute("href", "/clients");

  await page.getByTestId("import-undo").click();
  await page.getByTestId("undo-yes").click();
  await expect(page.getByTestId("import-undone")).toContainText("3 clients removed");
});

test("import clients: an Excel file asks for CSV instead", async ({ page }) => {
  await page.goto("/settings/import-clients");
  await page.getByTestId("import-file").setInputFiles({ name: "clients.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("PK..") });
  await expect(page.getByTestId("import-clients")).toContainText("Save as (or Download) → CSV");
  await expect(page.getByTestId("import-pick")).toBeVisible();
});
