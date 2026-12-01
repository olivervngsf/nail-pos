/* PolishOS offline start (service worker).
 * Lets the app OPEN with no internet: screens + their code are kept on the device.
 * - Screens (page loads): try the internet first (4 s on weak internet), else the copy on this device.
 *   A ticket / client never opened here = the shared "template" screen with its id filled in.
 *   Nothing on the device = /offline.html (plain words, links to screens that work).
 * - Code, styles, fonts (/_next/static, hashed names never change): from the device first.
 * - Never touched: /api, other websites (Supabase, Stripe), anything that is not a GET.
 * Data itself stays in the outbox / device copies (src/lib/offline); this file only keeps the screens.
 * Registered by src/components/OfflineStart.tsx, which also asks it to "warm" the main screens.
 */
const VERSION = "v1";
const PAGES = `polishos-pages-${VERSION}`;
const STATIC = `polishos-static-${VERSION}`;
const OFFLINE = "/offline.html";
const NET_WAIT_MS = 4000;
const STATIC_MAX = 800;

// Screens kept on the device. Anything else (client pay page, booking page, receipts…) is not stored.
const KEEP = [
  /^\/$/, /^\/today/, /^\/desk/, /^\/checkout/, /^\/calendar/, /^\/clients/, /^\/close-day/, /^\/payouts/,
  /^\/earnings/, /^\/numbers/, /^\/gift-cards/, /^\/clock/, /^\/settings/, /^\/me(\/|$)/, /^\/t(\/|$)/, /^\/admin/, /^\/kiosk/,
];
// Screens whose id lives in the address: one saved template, id filled in on the way out.
const TEMPLATE_ID = "sw-template-0";
const TEMPLATES = [
  { re: /^\/checkout\/([A-Za-z0-9_-]+)$/, url: `/checkout/${TEMPLATE_ID}` },
  { re: /^\/clients\/([A-Za-z0-9_-]+)$/, url: `/clients/${TEMPLATE_ID}` },
];

const keepable = (path) => KEEP.some((re) => re.test(path)) && !path.startsWith("/t/ticket/") && !path.startsWith("/t/pin");

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.add(new Request(OFFLINE, { cache: "reload" }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("polishos-") && k !== PAGES && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/")) return e.respondWith(fromDeviceFirst(req));
  // In-app page moves (React Server Components data): online = untouched; offline = fail fast,
  // so Next.js does a full page load, which the "navigate" branch below answers from the device.
  if (req.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return e.respondWith(fetch(req).catch(() => Response.error()));
  if (req.mode === "navigate") return e.respondWith(screen(req, url, e));
});

async function fromDeviceFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    const c = await caches.open(STATIC);
    await c.put(req, res.clone());
    trim(c);
  }
  return res;
}

async function trim(c) {
  const keys = await c.keys();
  for (let i = 0; i < keys.length - STATIC_MAX; i++) await c.delete(keys[i]); // oldest first
}

function withTimeout(p, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("slow")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (err) => { clearTimeout(t); reject(err); });
  });
}

async function screen(req, url, e) {
  const keep = keepable(url.pathname);
  const net = fetch(req).then(async (res) => {
    if (keep && res.ok && res.type === "basic" && (res.headers.get("content-type") || "").includes("text/html")) {
      const c = await caches.open(PAGES);
      await c.put(url.pathname + url.search, res.clone());
      e.waitUntil(cacheAssets(res.clone()));
    }
    return res;
  });
  try {
    return await withTimeout(net, keep ? NET_WAIT_MS : 15000);
  } catch {
    e.waitUntil(net.catch(() => {})); // weak internet: let the slow answer still update the device copy
    const saved = await fromDevice(url);
    if (saved) return saved;
    try { return await net; } catch { /* truly offline */ }
    return (await caches.match(OFFLINE)) || new Response("Offline", { status: 503 });
  }
}

async function fromDevice(url) {
  const c = await caches.open(PAGES);
  const exact = (await c.match(url.pathname + url.search)) || (await c.match(url.pathname));
  if (exact) return exact;
  for (const t of TEMPLATES) {
    const m = url.pathname.match(t.re);
    if (!m) continue;
    const tpl = await c.match(t.url);
    if (!tpl) return null;
    const html = (await tpl.text()).split(TEMPLATE_ID).join(m[1]);
    return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  // Same screen with other options (e.g. /calendar?view=week) beats the offline page.
  return keepable(url.pathname) ? (await c.match(url.pathname, { ignoreSearch: true })) || null : null;
}

// Keep every script / style / font a screen points to, so it can start with no internet.
async function cacheAssets(res) {
  try {
    const html = await res.text();
    const found = new Set();
    for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) found.add(m[0]);
    const c = await caches.open(STATIC);
    await Promise.all([...found].map(async (p) => {
      if (await c.match(p)) return;
      const r = await fetch(p).catch(() => null);
      if (r && r.ok) await c.put(p, r);
    }));
    trim(c);
  } catch { /* best effort */ }
}

// The app asks: keep these screens ready (online only). Templates are fetched under their template id.
self.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.type !== "warm" || !Array.isArray(d.routes)) return;
  const routes = [...d.routes.filter((r) => typeof r === "string" && r.startsWith("/")), ...TEMPLATES.map((t) => t.url)];
  e.waitUntil((async () => {
    const c = await caches.open(PAGES);
    for (const r of routes) {
      const res = await fetch(r, { credentials: "same-origin" }).catch(() => null);
      if (!res || !res.ok || res.redirected || !(res.headers.get("content-type") || "").includes("text/html")) continue;
      await c.put(r, res.clone());
      await cacheAssets(res);
    }
    const all = await self.clients.matchAll();
    all.forEach((cl) => cl.postMessage({ type: "warmed", count: routes.length }));
  })());
});
