// Design guard (Dec 3): keeps kit.css the one source of the look.
// 1. Every colour in DESIGN.md's front matter that names a kit token ("# --ink") must equal kit.css.
// 2. Every colour in tokens.json that kit.css defines must equal kit.css.
// 3. src/app/globals.css may not gain hand-typed hex colours (ratchet: lower MAX_HEX when you remove some).
import { readFileSync, readdirSync, statSync } from "node:fs";

const MAX_HEX = 139; // hex colours left in globals.css (Dec 3: 407 → 241 → 160 after white → var(--paper)); only ever lower this number
const kit = readFileSync("design/kit/kit.css", "utf8");
const vars = Object.fromEntries([...kit.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().toLowerCase()]));
const bad = [];

const front = readFileSync("DESIGN.md", "utf8").split(/^---$/m)[1] ?? "";
for (const m of front.matchAll(/^\s+([\w-]+):\s*"(#[0-9a-fA-F]{3,8})"\s*#\s*(--[\w-]+)/gm)) {
  const want = vars[m[3].slice(2)];
  if (!want) bad.push(`DESIGN.md ${m[1]} points to ${m[3]}, which kit.css doesn't define`);
  else if (want !== m[2].toLowerCase()) bad.push(`DESIGN.md ${m[1]} = ${m[2]}, kit.css ${m[3]} = ${want}`);
}

const tokens = JSON.parse(readFileSync("design/kit/tokens.json", "utf8"));
for (const t of tokens.color.tokens) {
  const want = vars[t.name];
  if (want && want !== t.value.toLowerCase()) bad.push(`tokens.json ${t.name} = ${t.value}, kit.css = ${want}`);
}

const hex = (readFileSync("src/app/globals.css", "utf8").match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).length;
if (hex > MAX_HEX) bad.push(`globals.css has ${hex} hex colours (max ${MAX_HEX}). Use a kit token (var(--ink), var(--jade-text)…) instead.`);

// 4. Polish P3 (Dec 14): nothing blinks forever. No `pulse` class / pulsing dot in a screen, and globals.css may only
//    loop spinners + skeleton shimmer.
const walk = (d) => readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });
for (const f of walk("src")) {
  const src = readFileSync(f, "utf8");
  if (/className=["{`][^"}`]*\bpulse\b(?!-)/.test(src)) bad.push(`${f} uses the blinking "pulse" class: use kit .spin-sm while working, a still .pill-ic ✓ when OK (DESIGN.md Polish P3).`);
}
for (const m of readFileSync("src/app/globals.css", "utf8").matchAll(/([^{}]+)\{[^}]*\binfinite\b[^}]*\}/g)) {
  if (!/spin|skel|shimmer|aria-busy|sk-/.test(m[1] + m[0])) bad.push(`globals.css: endless animation on "${m[1].trim().slice(0, 60)}" (DESIGN.md Polish P3).`);
}

// 5. Page widths (DESIGN.md Layout L1-L3): every screen with the left menu puts its content in kit <Page width>,
//    never a bare <main>. Exceptions: the Settings window + /me (own window size), the /kit sample page and full-screen sign-in gates (100dvh).
const PAGE_EXEMPT = /src\/app\/(settings|me|kit)\//;
for (const f of walk("src/app")) {
  if (PAGE_EXEMPT.test(f) && !f.includes("/me/more/")) continue;
  const src = readFileSync(f, "utf8");
  if (!/\b(LeftMenu|AdminShell)\b/.test(src)) continue;
  for (const m of src.matchAll(/<main\b[^>]*>/g)) {
    // a <main> nested inside a <Page as="div"> is fine: only flag files with no <Page at all, or a main that sits at a screen root
    const before = src.slice(0, m.index);
    const open = (before.match(/<Page\b/g) || []).length - (before.match(/<\/Page>/g) || []).length;
    if (open <= 0 && !/100dvh/.test(m[0])) bad.push(`${f}: bare <main> on a desk screen: use kit <Page width="full" | "contained"> (DESIGN.md Layout L1-L3).`);
  }
}

if (bad.length) {
  console.error("Design check failed:\n- " + bad.join("\n- "));
  process.exit(1);
}
console.log(`Design check OK: DESIGN.md + tokens.json match kit.css; globals.css hex colours ${hex}/${MAX_HEX}.`);
