import { expect, test } from "@playwright/test";

// DESIGN.md P9 (Dec 18): a small title over a group of rows starts where the rows' content starts
// (icon / avatar / word), never at the card or hover-box edge. Test copy.
const PAGES = ["/me/more", "/settings", "/admin"];

for (const url of PAGES) {
  test(`one edge: titles line up with row content on ${url}`, async ({ page }) => {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    const off = await page.evaluate(() => {
      const left = (e: Element) => {
        const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        let n: Node | null;
        while ((n = w.nextNode())) if (n.textContent?.trim()) { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().left; }
        return e.getBoundingClientRect().left;
      };
      const bad: string[] = [];
      for (const h of Array.from(document.querySelectorAll(".eyebrow, .lr-h, .set-lgroup-h"))) {
        const list = h.nextElementSibling;
        if (!h.getBoundingClientRect().width || !list) continue;
        const card = list.matches(".group, .lr-card, .lr-inset, .set-lcard") || list.querySelector(":scope > .group, :scope > .lr-card");
        if (!card) continue;
        const row = list.querySelector(".opt, .lr, .set-lrow, a, button");
        const first = row && Array.from(row.children).find((c) => c.getBoundingClientRect().width > 0);
        if (!first) continue;
        const d = Math.round(left(h) - first.getBoundingClientRect().left);
        if (Math.abs(d) > 1) bad.push(`${h.textContent?.trim()} is ${d}px off`);
      }
      return bad;
    });
    expect(off).toEqual([]);
  });
}
