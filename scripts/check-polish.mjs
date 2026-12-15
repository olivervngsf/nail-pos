// Polish guard (Dec 13, Oliver's 10 polish rules). Cheap CSS checks that run with `npm run design:check` (CI):
// 1. Button + chip text never wraps: kit .btn and .chip keep white-space:nowrap.
// 2. Page heights never jump on phones: no raw 100vh anywhere; 100dvh / 100svh only where --vh / --vh-min are defined.
// 3. Same hue per status colour: each kit family (jade, orange, red) keeps one hue (±10°) across base / soft / text.
// 4. Focus ring never removed silently: "outline: none/0" may only go down (each one needs its own ring: box-shadow or focus-within).
import { readFileSync } from "node:fs";

const MAX_OUTLINE_OFF = 15; // Dec 13 (each has its own ring); only ever lower this number
const kit = readFileSync("design/kit/kit.css", "utf8");
const app = readFileSync("src/app/globals.css", "utf8");
const bad = [];

for (const sel of [".btn", ".chip"]) {
  const rule = kit.match(new RegExp(`(^|\\n)\\${sel}\\{[^}]*\\}`))?.[0] ?? "";
  if (!/white-space:\s*nowrap/.test(rule)) bad.push(`kit.css ${sel} must keep white-space:nowrap (button text never wraps)`);
}

for (const [name, css] of [["kit.css", kit], ["globals.css", app]]) {
  css.split("\n").forEach((line, i) => {
    if (/\b100vh\b/.test(line)) bad.push(`${name}:${i + 1} uses 100vh: use var(--vh) (overlays) or var(--vh-min) (page min-height)`);
    if (name === "globals.css" && /100[ds]vh/.test(line) && !/^(:root|html\[data-text)/.test(line.trim()))
      bad.push(`globals.css:${i + 1} uses a raw 100dvh/100svh: use var(--vh) or var(--vh-min)`);
  });
}

const vars = Object.fromEntries([...kit.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
const hue = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return null;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
for (const fam of ["jade", "orange", "red"]) {
  const base = hue(vars[fam]);
  for (const k of Object.keys(vars).filter((k) => k.startsWith(`${fam}-`))) {
    const h = hue(vars[k]);
    const diff = h == null ? 0 : Math.min(Math.abs(h - base), 360 - Math.abs(h - base));
    if (diff > 10) bad.push(`kit.css --${k} (${vars[k]}) is ${Math.round(diff)}° off --${fam}'s hue: keep one hue per status colour`);
  }
}

const off = [kit, app].reduce((n, css) => n + (css.match(/outline:\s*(none|0)\b/g) ?? []).length, 0);
if (off > MAX_OUTLINE_OFF) bad.push(`${off} "outline: none" rules (max ${MAX_OUTLINE_OFF}). Keep the focus ring, or give the field its own ring (box-shadow / :focus-within).`);

if (bad.length) { console.error("Polish check failed:\n- " + bad.join("\n- ")); process.exit(1); }
console.log(`Polish check OK: nowrap buttons + chips, no 100vh, one hue per status colour, outline:none ${off}/${MAX_OUTLINE_OFF}.`);
