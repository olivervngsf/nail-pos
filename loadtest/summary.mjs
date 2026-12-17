// Merge the load-test result files (one per runner) into one plain report: loadtest/summary.mjs out1.json out2.json … > report.md
import { readFileSync, writeFileSync } from "node:fs";
const files = process.argv.slice(2);
const runs = files.map((f) => JSON.parse(readFileSync(f, "utf8")));
const q = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0);
const sorted = (a) => [...a].sort((x, y) => x - y);
const sum = (k) => runs.reduce((a, r) => a + (typeof k === "function" ? k(r) : r[k]), 0);
const samples = runs.flatMap((r) => r.samples);
const phases = ["warm", "normal", "busy", "belloff"];
const by = new Map();
for (const [name, ph, ms, ok] of samples) {
  const k = `${name}|${ph}`; const v = by.get(k) ?? { ms: [], bad: 0 }; v.ms.push(ms); if (!ok) v.bad++; by.set(k, v);
}
const names = [...new Set(samples.map((s) => s[0]))].sort();
const set = runs[0]?.settings ?? {};
let md = `# PolishOS load test\n\n`;
md += `- Runners: ${runs.length} · salons ${Math.min(...runs.map((r) => r.salons[0]))}–${Math.max(...runs.map((r) => r.salons[1]))} · screens ${sum("screens")} · signed in ${sum("signedIn")}\n`;
md += `- Live bell: ${sum((r) => r.bell.up)} connected of ${sum((r) => r.bell.tried)} tried · failed ${sum((r) => r.bell.failed)} · dropped ${sum((r) => r.bell.drops)} · up at end of warm-up ${sum("bellUpAtWarm")}\n`;
const up = sorted(runs.flatMap((r) => r.bell.upMs)), heard = sorted(runs.flatMap((r) => r.bell.heard));
md += `- Bell connect time ms: p50 ${q(up, 0.5)} · p95 ${q(up, 0.95)} · max ${q(up, 1)}\n`;
md += `- Bell reached other screens after a save (ms): n ${heard.length} · p50 ${q(heard, 0.5)} · p95 ${q(heard, 0.95)} · max ${q(heard, 1)}\n`;
md += `- Phases (s): ${JSON.stringify(set.PH)} · a visit every ${set.WRITE_NORMAL}s (normal) / ${set.WRITE_BUSY}s (busy) per salon\n\n`;
for (const ph of phases) {
  const inPh = samples.filter((s) => s[1] === ph);
  if (!inPh.length) continue;
  const secs = set.PH?.[ph] ?? 1;
  md += `## ${ph} · ${inPh.length} calls · ~${(inPh.length / secs).toFixed(1)} calls/s\n\n| call | n | p50 ms | p95 ms | p99 ms | max ms | errors |\n|---|---:|---:|---:|---:|---:|---:|\n`;
  for (const n of names) {
    const v = by.get(`${n}|${ph}`); if (!v) continue; const a = sorted(v.ms);
    md += `| ${n} | ${a.length} | ${q(a, 0.5)} | ${q(a, 0.95)} | ${q(a, 0.99)} | ${q(a, 1)} | ${v.bad} |\n`;
  }
  md += "\n";
}
const errs = {};
for (const r of runs) for (const [k, v] of Object.entries(r.errors)) errs[k] = (errs[k] ?? 0) + v;
md += `## Errors\n\n` + (Object.keys(errs).length ? Object.entries(errs).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${v} × ${k}`).join("\n") : "- none") + "\n";
process.stdout.write(md);
writeFileSync("loadtest-summary.json", JSON.stringify({ errs, byPhase: Object.fromEntries([...by].map(([k, v]) => { const a = sorted(v.ms); return [k, { n: a.length, p50: q(a, .5), p95: q(a, .95), p99: q(a, .99), max: q(a, 1), bad: v.bad }]; })) }));

// For Founder Admin → Speed → Load tests (POSTed by the workflow to /api/admin/speed-runs).
// Capacity = salons whose screens all got in, at busy-Saturday ("normal") pace, when the slowest 1 in 20 calls is
// under 1 s and under 1% fail. Missed = the real capacity is below this number (the note says so).
{
  const norm = sorted(samples.filter((s) => s[1] === "normal").map((s) => s[2]));
  const normBad = samples.filter((s) => s[1] === "normal" && !s[3]).length;
  const screens = sum("signedIn"), wanted = sum("screens");
  const salons = Math.floor(screens / Math.max(1, (wanted / Math.max(1, runs.reduce((a, r) => a + (r.salons[1] - r.salons[0] + 1), 0)))));
  const pass = norm.length > 0 && q(norm, 0.95) <= 1000 && normBad / Math.max(1, norm.length) < 0.01;
  const errors = Object.values(errs).reduce((a, b) => a + b, 0);
  const minutes = Math.round(Object.values(set.PH ?? {}).reduce((a, b) => a + b, 0) / 60);
  const url = process.env.RUN_URL;
  writeFileSync("speed-run.json", JSON.stringify({
    name: process.env.RUN_NAME || `Load test ${new Date().toISOString().slice(0, 10)}`,
    capacity: salons,
    summary: { p50: q(norm, 0.5), p95: q(norm, 0.95), errors, screens, screensWanted: wanted, salons: runs.reduce((a, r) => a + (r.salons[1] - r.salons[0] + 1), 0), minutes, url,
      note: pass ? `Passed at busy-Saturday pace with ${salons} salons.` : `Missed the goals at busy-Saturday pace: capacity is under ${salons}.` },
  }));
}
