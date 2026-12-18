// Signs + checks the demo-login pass (see src/lib/demoLock.ts). Server only: the key never reaches a browser.
import { createHmac, timingSafeEqual } from "node:crypto";
import { PASS_HOURS, type DemoPass } from "@/lib/demoLock";

function key(): string | null {
  const k = process.env.DEMO_PASS_SECRET || process.env.SUPABASE_SECRET_KEY;
  return k ? createHmac("sha256", k).update("polishos-demo-pass").digest("hex") : null;
}
const sign = (exp: number, k: string) => createHmac("sha256", k).update(`demo:${exp}`).digest("base64url");

export function makePass(now = Date.now()): DemoPass | null {
  const k = key();
  if (!k) return null;
  const exp = now + PASS_HOURS * 3600_000;
  return { exp, sig: sign(exp, k) };
}

export function passOk(p: Partial<DemoPass> | null | undefined, now = Date.now()): boolean {
  const k = key();
  if (!k || !p || typeof p.exp !== "number" || typeof p.sig !== "string") return false;
  if (p.exp <= now || p.exp > now + PASS_HOURS * 3600_000 + 60_000) return false;
  const a = Buffer.from(sign(p.exp, k)), b = Buffer.from(p.sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
