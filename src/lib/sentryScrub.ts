// What Sentry may see (browser + server). Errors only, never client or staff details: phone numbers, emails,
// sign-in / invite / PIN / pay link codes and tokens are blanked before anything leaves the device or server.
// No cookies, no request bodies, no IP (sendDefaultPii stays off), no session replay.

const PHONE = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const SECRET_KEYS = /^(c|code|token|t|key|pin|phone|email|secret|password|session|credit_session|confirm|invite|access_token|refresh_token)$/i;
const BEARER = /\b(Bearer|sk_(live|test)|rk_(live|test)|whsec)_?[A-Za-z0-9._-]{8,}/g;

/** Blank phones, emails and keys inside a piece of text. */
export function scrubText(s: string): string {
  return s.replace(EMAIL, "[email]").replace(BEARER, "[key]").replace(PHONE, "[phone]");
}

/** Blank secret query values in a URL (?c=, ?token=, ?code=…) plus any phone/email in it. Keeps the path. */
export function scrubUrl(u: string): string {
  const q = u.indexOf("?");
  if (q < 0) return scrubText(u);
  const [base, rest] = [u.slice(0, q), u.slice(q + 1)];
  const [query, hash = ""] = rest.split("#");
  const parts = query.split("&").map((p) => {
    const i = p.indexOf("=");
    if (i < 0) return p;
    return SECRET_KEYS.test(decodeURIComponent(p.slice(0, i))) ? `${p.slice(0, i)}=[x]` : scrubText(p);
  });
  return scrubText(base) + "?" + parts.join("&") + (hash ? "#" + scrubText(hash) : "");
}

type Frameish = { vars?: unknown };
type Ev = {
  message?: string;
  request?: { url?: string; query_string?: unknown; cookies?: unknown; data?: unknown; headers?: Record<string, string> };
  user?: unknown;
  exception?: { values?: { value?: string; stacktrace?: { frames?: Frameish[] } }[] };
  breadcrumbs?: { message?: string; data?: Record<string, unknown> }[];
  extra?: unknown;
};

/** Sentry beforeSend: the last stop before an error leaves. Returns the same event, cleaned. */
export function scrubEvent<T>(event: T): T {
  const e = event as Ev;
  if (e.message) e.message = scrubText(e.message);
  if (e.request) {
    if (e.request.url) e.request.url = scrubUrl(e.request.url);
    delete e.request.query_string; delete e.request.cookies; delete e.request.data;
    if (e.request.headers) {
      for (const h of Object.keys(e.request.headers)) if (/cookie|authorization|x-forwarded-for|x-real-ip/i.test(h)) delete e.request.headers[h];
    }
  }
  delete e.user; delete e.extra;
  for (const v of e.exception?.values ?? []) {
    if (v.value) v.value = scrubText(v.value);
    for (const f of v.stacktrace?.frames ?? []) delete f.vars;
  }
  for (const b of e.breadcrumbs ?? []) {
    if (b.message) b.message = scrubText(b.message);
    if (b.data) for (const k of Object.keys(b.data)) {
      const val = b.data[k];
      if (typeof val === "string") b.data[k] = /url|to|from/i.test(k) ? scrubUrl(val) : scrubText(val);
    }
  }
  return event;
}

/** Shared Sentry options for every place it starts (browser, server, edge). */
export const sentryBase = {
  // Errors only: no speed traces (they carry page addresses + cost quota; Speed lives in Founder Admin).
  tracesSampleRate: 0,
  sendDefaultPii: false,
  // Salon devices lose internet a lot: those are expected, not bugs.
  ignoreErrors: ["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed", "AbortError", "The user aborted a request."],
  beforeSend: scrubEvent,
};
