-- Stripe test vs live (Dec 18, go-live must-fix): every Stripe id we keep says which Stripe mode made it.
-- A test id (acct_, tml_ location, tmr_ reader, cus_/sub_ billing) means nothing to the live key, and the other way round.
-- The app only uses rows whose livemode matches the key it runs with; the switch below clears the other mode's ids.
-- Every row saved before today was made with the sandbox key (no live key has ever been set), so the default is false.

alter table public.stripe_accounts add column if not exists livemode boolean not null default false;
alter table public.salon_billing  add column if not exists livemode boolean not null default false;
alter table public.card_readers   add column if not exists livemode boolean not null default false;

comment on column public.stripe_accounts.livemode is 'true = made with the live Stripe key; the app ignores rows from the other mode';
comment on column public.salon_billing.livemode  is 'true = customer/subscription on the live Stripe account';
comment on column public.card_readers.livemode   is 'true = reader registered with the live Stripe key';

-- Clean-up at the switch (and harmless any time): drop ids from the other mode so nothing tries to use them.
--  · stripe_accounts row of the other mode: deleted (the owner connects again; the salon's own Stripe account stays at Stripe)
--  · card readers of the other mode: archived (pay_requests still point at them, so never deleted)
--  · salon_billing of the other mode: customer, plan and card cleared, status back to none
-- Server only (service role). Returns what it cleared.
create or replace function public.stripe_mode_switch(p_live boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  n_acct int; n_read int; n_bill int;
begin
  if p_live is null then raise exception 'mode needed'; end if;

  update public.card_readers set archived_at = now()
   where livemode <> p_live and archived_at is null;
  get diagnostics n_read = row_count;

  delete from public.stripe_accounts where livemode <> p_live;
  get diagnostics n_acct = row_count;

  update public.salon_billing
     set customer_id = null, subscription_id = null, status = 'none', cycle = null, current_period_end = null,
         trial_end = null, cancel_at_period_end = false, card_brand = null, card_last4 = null, card_exp = null,
         livemode = p_live, updated_at = now()
   where livemode <> p_live;
  get diagnostics n_bill = row_count;

  return jsonb_build_object('live', p_live, 'accounts', n_acct, 'readers', n_read, 'billing', n_bill);
end;
$$;

revoke all on function public.stripe_mode_switch(boolean) from public, anon, authenticated;
grant execute on function public.stripe_mode_switch(boolean) to service_role;
