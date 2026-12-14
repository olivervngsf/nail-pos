import { expect, test, type Page } from "@playwright/test";
import { DESK } from "./screens";

// Polish rules (Dec 13): button + chip text never wraps (Vietnamese runs long), no thin small text,
// nothing scrolls sideways on an iPad (820), the focus ring is always visible, the booking link has a preview card.

const SCREENS = ["/checkout", "/calendar", "/clients", "/today?view=board", "/numbers", "/payouts", "/settings/team", "/settings/booking-page", "/settings/salon", "/me/more", "/demo", "/t", "/kiosk"];

async function facts(page: Page) {
  return page.evaluate(() => {
    const vis = (e: Element) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
    const wraps: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("button, .btn, .chip, [role=tab]")) {
      if (!vis(el) || el.closest(".lv, .cb")) continue;
      const txt = el.innerText.trim();
      if (!txt || txt.includes("\n")) continue; // a tile with two lines on purpose
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (tw.nextNode()) {
        const tn = tw.currentNode;
        if (!tn.textContent?.trim()) continue;
        const rg = document.createRange(); rg.selectNodeContents(tn);
        // two lines of text = taller than ~1.9 × the font size (accents on Vietnamese letters stay inside one line)
        if (rg.getBoundingClientRect().height > parseFloat(getComputedStyle(tn.parentElement!).fontSize) * 1.9) { wraps.push(txt.slice(0, 40)); break; }
      }
    }
    const thin: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement;
      if (!el || !walker.currentNode.textContent?.trim() || !vis(el)) continue;
      const cs = getComputedStyle(el);
      if (parseFloat(cs.fontSize) <= 13 && parseInt(cs.fontWeight) < 400) thin.push(walker.currentNode.textContent.trim().slice(0, 30));
    }
    return { wraps, thin, wide: document.documentElement.scrollWidth - innerWidth };
  });
}

test("polish: in Vietnamese, button + chip text stays on one line and small text is never thin", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem("nailpos.lang", "vi"));
  for (const url of SCREENS) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    const f = await facts(page);
    expect(f.wraps, `${url} button text wraps`).toEqual([]);
    expect(f.thin, `${url} thin small text`).toEqual([]);
  }
});

test("polish: iPad width (820) never scrolls sideways", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one size run is enough");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 820, height: 1180 });
  for (const url of [...DESK, "/demo", "/t", "/kiosk"]) {
    await page.goto(url);
    expect((await facts(page)).wide, `${url} sideways scroll at 820`).toBeLessThanOrEqual(0);
  }
});

test("polish: keyboard focus always shows a ring", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard = desktop");
  for (const url of ["/checkout", "/settings/team", "/me", "/demo"]) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press("Tab");
      const miss = await page.evaluate(() => {
        let e = document.activeElement as HTMLElement | null;
        if (!e || e === document.body) return null;
        // the ring may sit on the field or on its box (:focus-within)
        for (let n = 0; e && n < 2; n++, e = e.parentElement) {
          const cs = getComputedStyle(e);
          if ((cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none") return null;
        }
        const a = document.activeElement as HTMLElement;
        return `${a.tagName} ${a.className} ${a.innerText || a.getAttribute("aria-label") || ""}`.slice(0, 60);
      });
      expect(miss, `${url} focus ring missing`).toBeNull();
    }
  }
});

test("polish: a shared booking link shows a preview card (title + image)", async ({ page, request }) => {
  await page.goto("/demo");
  await expect(page).toHaveTitle(/Test Nails/);
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(og).toContain("/demo/opengraph-image");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  const img = await request.get(new URL(og!).pathname);
  expect(img.status()).toBe(200);
  expect(img.headers()["content-type"]).toContain("image/png");
});
