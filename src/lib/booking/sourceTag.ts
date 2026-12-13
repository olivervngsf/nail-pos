/** Corner tag on a calendar booking = how it was booked. Three tags only (Oliver, Dec 12): WEB · PHONE · WALK-IN.
 *  Desk and the tech's own phone count as WALK-IN (booked in the salon), same as kiosk + walk-in. */
export type SourceTag = "web" | "phone" | "walk";
export const ONLINE_SOURCES = new Set(["web", "google", "website", "instagram", "qr", "text"]);
export const sourceTag = (source: string): SourceTag => (ONLINE_SOURCES.has(source) ? "web" : source === "phone" ? "phone" : "walk");
/** i18n key in "calendar" for each tag. */
export const SOURCE_TAG_KEY: Record<SourceTag, string> = { web: "srcTagOnline", phone: "srcTagPhone", walk: "srcTagWalk" };
