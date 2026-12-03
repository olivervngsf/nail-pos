import { expect, test } from "@playwright/test";

// Owner Insights = Numbers v2 (test copy = sample salon, owner): tabs, drill-down drawer, line chart day tip,
// services money map + promote panel, team table, report card grades, CSV export.
test("owner insights: tabs, drill down, chart tip, services, team, report, export", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Sample data only has tickets up to "now": pin a Wednesday afternoon (CI runs in UTC).
  await page.clock.setFixedTime(new Date(2026, 10, 18, 15, 0, 0));
  await page.goto("/numbers");
  await expect(page.getByTestId("kpi-sales")).toContainText("$");
  await expect(page.getByTestId("oi-ideas")).toBeVisible();

  // line chart: hover/tap a day → that day's numbers
  await page.getByTestId("day-2").click();
  await expect(page.getByTestId("oi-tip")).toContainText("tickets");

  // drill down: why sales moved
  await page.getByTestId("oi-why").click();
  await expect(page.getByTestId("oi-drawer")).toContainText("What moved it");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("oi-drawer")).toHaveCount(0);

  await page.getByTestId("tab-services").click();
  await expect(page.getByTestId("oi-treemap")).toBeVisible();
  await page.getByTestId("oi-svc").nth(1).click();
  await expect(page.getByTestId("oi-promote")).toBeVisible();

  await page.getByTestId("tab-clients").click();
  await expect(page.getByTestId("oi-lost")).toContainText("Jen Park");

  await page.getByTestId("tab-team").click();
  await expect(page.getByTestId("nm-staff").locator("tbody tr")).toHaveCount(3);
  await page.getByTestId("oi-tech").first().click();
  await expect(page.getByTestId("oi-drawer")).toContainText("Top services");
  await page.keyboard.press("Escape");

  await page.getByTestId("tab-report").click();
  await expect(page.getByTestId("oi-grades").locator("button")).toHaveCount(6);

  await page.getByTestId("per-week").click();
  if (page.viewportSize()!.width >= 600) { // phones hide the CSV button (accountant work = computer)
    const dl = page.waitForEvent("download");
    await page.getByTestId("nm-export").click();
    expect((await dl).suggestedFilename()).toContain("numbers-week.csv");
  }
  // Any day or range, back and forward (Oliver, Dec 2).
  await page.getByTestId("tab-overview").click();
  await page.getByTestId("per-month").click();
  await page.getByTestId("oi-prev").click();
  await expect(page.getByTestId("oi-now")).toBeVisible();
  await page.getByTestId("oi-next").click();
  await expect(page.getByTestId("oi-now")).toHaveCount(0);
  await page.getByTestId("oi-range").click();
  await page.getByTestId("dp-preset-p30").click();
  await expect(page.getByTestId("oi-range")).toHaveAttribute("data-to", /\d{4}-\d{2}-\d{2}/);
  await expect(page.getByTestId("kpi-sales")).toBeVisible();
  expect(errors).toEqual([]);
});
