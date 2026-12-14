/** How a booking came in. Three kinds only (Oliver, Dec 14): ONLINE · PHONE · WALK-IN, everywhere a source is shown.
 *  Online = booking page, Google, website, Instagram, QR, text link. Phone = a call. Everything booked in the salon
 *  (walk-in, desk, kiosk, the tech's own phone) = WALK-IN. The stored source keeps its detail; only the label is one of three. */
export type SourceTag = "web" | "phone" | "walk";
export type SourceKind = "online" | "phone" | "walk_in";
export const ONLINE_SOURCES = new Set(["web", "google", "website", "instagram", "qr", "text"]);
export const sourceTag = (source: string): SourceTag => (ONLINE_SOURCES.has(source) ? "web" : source === "phone" ? "phone" : "walk");
export const sourceKind = (source: string): SourceKind => ({ web: "online", phone: "phone", walk: "walk_in" } as const)[sourceTag(source)];
/** The three kinds in the order they are shown. */
export const SOURCE_KINDS: SourceKind[] = ["online", "phone", "walk_in"];
/** Count rows by kind (keeps the order above, drops empty kinds). */
export function bySourceKind<T extends { source: string; n: number }>(rows: T[]): { kind: SourceKind; n: number }[] {
  const n: Record<SourceKind, number> = { online: 0, phone: 0, walk_in: 0 };
  for (const r of rows) n[sourceKind(r.source)] += r.n;
  return SOURCE_KINDS.map((kind) => ({ kind, n: n[kind] })).filter((r) => r.n > 0);
}
/** i18n key in "calendar" for each corner tag. */
export const SOURCE_TAG_KEY: Record<SourceTag, string> = { web: "srcTagOnline", phone: "srcTagPhone", walk: "srcTagWalk" };
/** i18n key in "calendar" for each kind as a word ("Online", "Phone", "Walk-in"). */
export const SOURCE_KIND_KEY: Record<SourceKind, string> = { online: "src3_online", phone: "src3_phone", walk_in: "src3_walk_in" };
