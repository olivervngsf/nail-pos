import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkRefs, isGone, rowExists, StripeGone } from "./webhookRefs";

const S = "11111111-1111-4111-8111-111111111111", T = "22222222-2222-4222-8222-222222222222";
// Tiny fake: `rows` = ids that exist per table; `down` = the database errors.
const fake = (rows: Record<string, string[]>, down = false) => ({
  from: (table: string) => ({ select: () => ({ eq: (_c: string, id: string) => ({
    maybeSingle: async () => down ? { data: null, error: { message: "down" } } : { data: rows[table]?.includes(id) ? { id } : null, error: null },
  }) }) }),
}) as unknown as SupabaseClient;

describe("webhook refs", () => {
  it("keeps rows that exist", async () => {
    expect(await checkRefs(fake({ salons: [S], tickets: [T] }), S, T)).toEqual({ salonId: S, ticketId: T, missing: [], dbDown: false });
  });
  it("drops a missing salon / ticket instead of failing", async () => {
    expect(await checkRefs(fake({ salons: [S] }), S, T)).toEqual({ salonId: S, ticketId: null, missing: ["ticket"], dbDown: false });
    expect(await checkRefs(fake({}), S, T)).toEqual({ salonId: null, ticketId: null, missing: ["salon", "ticket"], dbDown: false });
  });
  it("treats a bad id as missing, no id as nothing to check", async () => {
    expect(await rowExists(fake({}), "salons", "not-a-uuid")).toBe(false);
    expect(await checkRefs(fake({}), null, undefined)).toEqual({ salonId: null, ticketId: null, missing: [], dbDown: false });
  });
  it("says when the database is down (so Stripe retries)", async () => {
    expect((await checkRefs(fake({}, true), S, null)).dbDown).toBe(true);
  });
  it("marks gone errors", () => {
    expect(isGone(new StripeGone("No such payment."))).toBe(true);
    expect(isGone(new Error("boom"))).toBe(false);
  });
});
