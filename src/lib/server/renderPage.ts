// Open a menu page like a real browser and return its text, for pages that fill in services + prices with code after
// they load (ABC, Booksy, Vagaro, Square, Wix…: a plain fetch sees an empty page).
// 1. load it and wait for the page to settle, 2. if no prices show yet, open folded sections one by one
// (accordions, "Pedicures · 6 services" rows, <details>), keeping the text each one shows, 3. hand all text back.
// Safety: every request the page makes goes through `checkHost` (the route passes the SSRF guard), pictures/fonts/video
// are skipped, the whole thing stops at `budgetMs`. On Vercel the browser is @sparticuz/chromium; elsewhere (dev, CI) the
// Chromium Playwright already has.
import type { Browser, Page } from "playwright-core";

export type RenderOpts = { checkHost: (host: string) => Promise<void>; budgetMs?: number; maxClicks?: number };

const PRICE = /\$\s?\d/;
export const hasPrices = (t: string) => PRICE.test(t);

async function launch(): Promise<Browser> {
  const { chromium } = await import("playwright-core");
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const sp = (await import("@sparticuz/chromium")).default;
    return chromium.launch({ executablePath: await sp.executablePath(), args: sp.args, headless: true });
  }
  // dev container: Chromium at /opt/pw-browsers; CI: Playwright's own download (no path needed)
  const { existsSync } = await import("node:fs");
  const path = process.env.CHROMIUM_PATH || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
  return chromium.launch({ headless: true, executablePath: path });
}

/** Text of the page as a person sees it (no scripts/styles), lines kept. */
const bodyText = (p: Page) => p.evaluate(() => (document.body?.innerText ?? "").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim());

/** Mark folded sections to open: aria-expanded=false, <summary>, and short clickable rows (cursor: pointer, no link away). */
async function markOpeners(p: Page): Promise<number> {
  return p.evaluate(() => {
    document.querySelectorAll("[data-mr]").forEach((e) => e.removeAttribute("data-mr"));
    const out: Element[] = [];
    const seen = new Set<Element>();
    const add = (el: Element) => { if (!seen.has(el)) { seen.add(el); out.push(el); } };
    document.querySelectorAll('[aria-expanded="false"], details:not([open]) > summary').forEach(add);
    const all = Array.from(document.querySelectorAll<HTMLElement>("body *"));
    for (const el of all) {
      if (out.length >= 60) break;
      const cs = getComputedStyle(el);
      if (cs.cursor !== "pointer" || cs.visibility === "hidden" || cs.display === "none") continue;
      const txt = (el.innerText || "").trim();
      if (txt.length < 2 || txt.length > 80 || /\$\s?\d/.test(txt)) continue;
      // a link to another page or a form button is not a folded section
      const a = el.closest("a[href]") as HTMLAnchorElement | null;
      if (a && a.getAttribute("href") && !/^#|^javascript:/i.test(a.getAttribute("href")!)) continue;
      if (el.closest("form, nav, header, footer")) continue;
      if (/^(back|menu|home|book|login|sign in|cart|close|×|x)$/i.test(txt)) continue;
      // outermost clickable wins: skip if a clickable parent is already in the list
      let par = el.parentElement, inside = false;
      while (par) { if (seen.has(par)) { inside = true; break; } par = par.parentElement; }
      if (!inside) add(el);
    }
    out.forEach((el, i) => el.setAttribute("data-mr", String(i)));
    return out.length;
  });
}

export async function renderMenuText(url: URL, o: RenderOpts): Promise<string> {
  const end = Date.now() + (o.budgetMs ?? 25_000);
  const left = () => Math.max(0, end - Date.now());
  const ok = new Map<string, Promise<boolean>>();
  const hostOk = (h: string) => {
    if (!ok.has(h)) ok.set(h, o.checkHost(h).then(() => true, () => false));
    return ok.get(h)!;
  };
  const browser = await launch();
  try {
    const ctx = await browser.newContext({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36 PolishOS-menu-reader",
      viewport: { width: 1280, height: 900 },
      serviceWorkers: "block",
      acceptDownloads: false,
    });
    await ctx.route("**/*", async (route) => {
      const r = route.request();
      let u: URL;
      try { u = new URL(r.url()); } catch { return route.abort(); }
      if (u.protocol === "data:" || u.protocol === "blob:") return route.continue();
      if (!/^https?:$/.test(u.protocol)) return route.abort();
      if (["image", "media", "font"].includes(r.resourceType())) return route.abort();
      if (!(await hostOk(u.hostname))) return route.abort();
      return route.continue();
    });
    const p = await ctx.newPage();
    p.on("dialog", (d) => d.dismiss().catch(() => {}));
    p.on("popup", (w) => w.close().catch(() => {}));
    await p.goto(url.href, { waitUntil: "domcontentloaded", timeout: Math.min(15_000, left()) });
    await p.waitForLoadState("networkidle", { timeout: Math.min(6_000, left()) }).catch(() => {});
    const first = await bodyText(p);
    const parts = [first];
    const home = p.url();
    const n = await markOpeners(p).catch(() => 0);
    // A section that opens as a new screen (the list is gone): go back the way a person would
    // (browser Back, then the page's own Back button, then load the page again), and mark the list again.
    const restore = async () => {
      if (p.url() !== home) await p.goBack({ timeout: Math.min(5_000, left()) }).catch(() => {});
      if ((await markOpeners(p).catch(() => 0)) >= n) return;
      const back = p.getByText(/^[‹<←\s]*back$/i).first();
      if (await back.count().catch(() => 0)) {
        await back.click({ timeout: 1500 }).catch(() => {});
        await p.waitForTimeout(250);
        if ((await markOpeners(p).catch(() => 0)) >= n) return;
      }
      await p.goto(home, { waitUntil: "domcontentloaded", timeout: Math.min(10_000, left()) }).catch(() => {});
      await p.waitForLoadState("networkidle", { timeout: Math.min(4_000, left()) }).catch(() => {});
      await markOpeners(p).catch(() => 0);
    };
    const max = Math.min(n, o.maxClicks ?? 40);
    for (let i = 0; i < max && left() > 1500; i++) {
      const el = p.locator(`[data-mr="${i}"]`).first();
      if (!(await el.count().catch(() => 0))) continue;
      await el.scrollIntoViewIfNeeded({ timeout: 1000 }).catch(() => {});
      const clicked = await el.click({ timeout: 1500, noWaitAfter: true }).then(() => true, () => false);
      if (!clicked) continue;
      await p.waitForLoadState("networkidle", { timeout: Math.min(1_500, left()) }).catch(() => {});
      await p.waitForTimeout(250);
      const t = await bodyText(p).catch(() => "");
      if (t) parts.push(t);
      const listGone = p.url() !== home || !(await p.locator(`[data-mr="${i + 1 < max ? i + 1 : i}"]`).count().catch(() => 0));
      if (listGone && i + 1 < max) await restore();
    }
    // Keep each line once, in the order first seen (sections that stay open repeat on every click).
    const seen = new Set<string>(), lines: string[] = [];
    for (const part of parts) for (const raw of part.split("\n")) {
      const l = raw.trim();
      if (l && !seen.has(l)) { seen.add(l); lines.push(l); }
    }
    return lines.join("\n").slice(0, 80_000);
  } finally {
    await browser.close().catch(() => {});
  }
}
