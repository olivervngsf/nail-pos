// Lotus Demo Nails (Oliver, Dec 18): the sales demo salon. It lives on the LIVE database for good,
// side by side with real salons, and is never wiped. Oliver walks owners through it, so every new
// feature must show up there too. Real salons never see it (salon wall).
// One id everywhere: the seeds (supabase/seed/test_salon.sql) and demo_live.sql use it.
export const DEMO_SALON_ID = "7e570000-0000-4000-8000-000000000001";

/** True for the sales demo salon. Founder Admin shows it as "Demo" and never makes a to-do for it. */
export const isDemoSalon = (id: string | null | undefined): boolean => id === DEMO_SALON_ID;
