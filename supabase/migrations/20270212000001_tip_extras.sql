-- Client pay page: a client can give one tech an extra tip on top of the shared tip (Oliver, Dec 12: "tip Kim $10 extra").
--   pay_requests.tip_extras = [{ "staffId": uuid, "cents": n }] saved when the client taps Pay (server only, from the
--   pay link route). settle() takes these off the Stripe tip first, each to its tech, and shares the rest the normal way;
--   settle_card already writes one tip line per tech, so payouts, Numbers and the earnings slips see it with no change.
alter table public.pay_requests add column if not exists tip_extras jsonb not null default '[]'::jsonb
  check (jsonb_typeof(tip_extras) = 'array');
comment on column public.pay_requests.tip_extras is 'Extra tip per tech the client picked on the pay page: [{staffId, cents}]. Part of tip_cents, not on top.';
