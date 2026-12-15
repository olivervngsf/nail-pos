import { expect, test } from "@playwright/test";

// Page widths (DESIGN.md Layout rules L1–L3, Dec 15): every desk/owner page wraps its content in kit <Page width>.
// full = work surfaces that fill the screen; contained = reading pages, content ≤ 1200px, centered. Top bar stays full.
// Add a new desk/owner page here with the width it picked.
const PAGES: [string, "full" | "contained"][] = [
  ["/calendar", "full"],
  ["/calendar?view=week", "full"],
  ["/calendar?view=month", "full"],
  ["/today?view=board", "full"],
  ["/close-day", "full"],
  ["/clients", "full"],
  ["/admin/salons", "full"],
  ["/checkout", "contained"],
  ["/numbers", "contained"],
  ["/payouts", "contained"],
  ["/gift-cards", "contained"],
  ["/clients/c1", "contained"],
  ["/earnings", "contained"],
  ["/admin", "contained"],
  ["/admin/system", "contained"],
];

test("page widths: full pages fill the screen, reading pages stay 1200px and centered", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only");
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1920, height: 1000 });
  for (const [url, want] of PAGES) {
    await page.goto(url);
    const box = page.locator(`.app > .col [data-page]`).first();
    await expect(box, url).toHaveAttribute("data-page", want);
    const m = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(".app > .col [data-page]")!;
      const col = el.closest(".col")!.getBoundingClientRect();
      const bar = document.querySelector(".app > .col > .bar")!.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      return { colW: col.width, barW: bar.width, w: b.width, left: b.left - col.left, right: col.right - b.right };
    });
    expect(Math.round(m.barW), `${url} top bar full width`).toBe(Math.round(m.colW));
    if (want === "full") expect(m.w, `${url} fills the screen`).toBeGreaterThan(m.colW - 2);
    else {
      expect(m.w, `${url} content ≤ 1200px + side padding`).toBeLessThanOrEqual(1249);
      expect(m.w, `${url} capped on a big screen`).toBeLessThan(m.colW - 100);
      expect(Math.abs(m.left - m.right), `${url} centered`).toBeLessThan(2);
    }
  }
});
