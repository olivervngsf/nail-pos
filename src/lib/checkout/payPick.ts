// The salon's usual way to pay, learned on this device (Design laws: default effect + Von Restorff).
// Each pick on "How is the client paying?" adds one. Once a way has 3+ picks and is the most used,
// its tile gets a ring + "Most used here". Nothing is picked for the desk: it's a hint, one tap still decides.

export type PayKey = "tap" | "app" | "reader" | "cash" | "link" | "gift";
export type PayCounts = Partial<Record<PayKey, number>>;

const KEY = (salon: string) => `nailpos.payPick.${salon}`;

/** Most used way with at least `min` picks; a tie = no hint (we don't guess). Only ways on screen count. */
export function usualPay(c: PayCounts, shown: PayKey[], min = 3): PayKey | null {
  const rows = shown.map((k) => [k, c[k] ?? 0] as const).sort((a, b) => b[1] - a[1]);
  if (!rows.length || rows[0][1] < min) return null;
  if (rows[1] && rows[1][1] === rows[0][1]) return null;
  return rows[0][0];
}

export function readPay(salon: string): PayCounts {
  try { return JSON.parse(localStorage.getItem(KEY(salon)) ?? "{}") as PayCounts; } catch { return {}; }
}

export function notePay(salon: string, k: PayKey): PayCounts {
  const c = readPay(salon);
  const next = { ...c, [k]: (c[k] ?? 0) + 1 };
  try { localStorage.setItem(KEY(salon), JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}
