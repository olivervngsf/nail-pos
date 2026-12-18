"use client";
// Device side of the demo-login lock (rules in src/lib/demoLock.ts).
import { api } from "@/lib/api";
import { PASS_KEY, readPass, type DemoPass } from "@/lib/demoLock";

export function savedPass(): DemoPass | null {
  try { return readPass(localStorage.getItem(PASS_KEY)); } catch { return null; }
}

/** Admin only: ask the server for a 12h pass and keep it on this device. */
export async function unlockDemo(): Promise<DemoPass> {
  const { pass } = await api<{ pass: DemoPass }>("/api/demo-pass", { action: "unlock" });
  localStorage.setItem(PASS_KEY, JSON.stringify(pass));
  return pass;
}

export function lockDemo() {
  try { localStorage.removeItem(PASS_KEY); } catch { /* ignore */ }
}

/** Is this device unlocked? Checks the signature with our server; offline = trust an unexpired saved pass. */
export async function demoUnlocked(): Promise<boolean> {
  const p = savedPass();
  if (!p) return false;
  try {
    const r = await fetch("/api/demo-pass", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "check", pass: p }) });
    if (!r.ok) return true; // server hiccup: the saved pass is still in date
    const ok = Boolean(((await r.json()) as { ok?: boolean }).ok);
    if (!ok) lockDemo();
    return ok;
  } catch {
    return true; // offline
  }
}
