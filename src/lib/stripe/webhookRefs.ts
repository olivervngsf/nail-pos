// Stripe webhooks must answer 200 for anything we can't act on, or Stripe retries it for 3 days and then turns the
// webhook off. A missing salon or ticket (deleted demo salon, test data wiped, a typo'd id in metadata) is never
// going to appear later, so we save the event without that link and skip it. Only a real database outage answers 500.
import type { SupabaseClient } from "@supabase/supabase-js";

/** Thrown when the row a Stripe event points at is gone (no pay request, no salon account). The webhook answers 200. */
export class StripeGone extends Error {
  readonly gone = true;
}
export const isGone = (e: unknown): boolean => !!e && typeof e === "object" && (e as { gone?: boolean }).gone === true;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Does this row exist? true / false; null = the database didn't answer (caller answers 500 so Stripe retries). */
export async function rowExists(db: SupabaseClient, table: "salons" | "tickets", id: string | null | undefined): Promise<boolean | null> {
  if (!id || !UUID.test(id)) return false;
  const { data, error } = await db.from(table).select("id").eq("id", id).maybeSingle();
  if (error) return null;
  return !!data;
}

export type Refs = { salonId: string | null; ticketId: string | null; missing: string[]; dbDown: boolean };

/** Check the salon + ticket an event names. Missing ones come back null (safe to save) and listed in `missing`. */
export async function checkRefs(db: SupabaseClient, salonId?: string | null, ticketId?: string | null): Promise<Refs> {
  const [s, t] = await Promise.all([salonId ? rowExists(db, "salons", salonId) : true, ticketId ? rowExists(db, "tickets", ticketId) : true]);
  const missing = [...(salonId && s === false ? ["salon"] : []), ...(ticketId && t === false ? ["ticket"] : [])];
  return { salonId: salonId && s ? salonId : null, ticketId: ticketId && t ? ticketId : null, missing, dbDown: s === null || t === null };
}

/** The 200 we answer for an event we saved but can't act on. */
export const skipped = (why: string) => Response.json({ received: true, skipped: why });
