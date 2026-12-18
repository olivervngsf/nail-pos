-- Stripe test vs live (migration 20270313000001_stripe_mode): saved Stripe ids carry their mode, and the switch
-- clears the other mode's ids (account row deleted, readers archived, billing emptied). Server only. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000bd01', '14085550931', 'authenticated', 'authenticated');  -- platform admin
insert into public.platform_admins (auth_user_id, note) values ('00000000-0000-0000-0000-00000000bd01', 'test admin');
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000bd01","role":"authenticated"}', true);
insert into t_out select 'a', public.admin_create_salon('Mode Nails', 'CA', 'Mo Owner', '+14085550932');
insert into t_out select 'b', public.admin_create_salon('Live Nails', 'CA', 'Li Owner', '+14085550933');
reset role;

-- salon A: everything from the sandbox (default livemode = false); salon B: already live
insert into public.stripe_accounts (salon_id, account_id, charges_enabled, location_id)
  values (((select v from t_out where k = 'a')->>'salon_id')::uuid, 'acct_test_mode', true, 'tml_test');
insert into public.card_readers (id, salon_id) values ('tmr_test_mode', ((select v from t_out where k = 'a')->>'salon_id')::uuid);
insert into public.salon_billing (salon_id, customer_id, subscription_id, status, card_last4)
  values (((select v from t_out where k = 'a')->>'salon_id')::uuid, 'cus_test_mode', 'sub_test_mode', 'active', '4242');
insert into public.stripe_accounts (salon_id, account_id, livemode)
  values (((select v from t_out where k = 'b')->>'salon_id')::uuid, 'acct_live_mode', true);
insert into public.salon_billing (salon_id, customer_id, status, livemode)
  values (((select v from t_out where k = 'b')->>'salon_id')::uuid, 'cus_live_mode', 'active', true);

-- the app can't call the switch
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000bd01","role":"authenticated"}', true);
do $$ begin
  perform public.stripe_mode_switch(true);
  raise exception 'FAIL: a signed-in person ran the Stripe mode switch';
exception when insufficient_privilege then null;
end $$;
reset role;

-- switch to live (server)
insert into t_out select 'r', public.stripe_mode_switch(true);
do $$ declare r jsonb := (select v from t_out where k = 'r'); a uuid := ((select v from t_out where k = 'a')->>'salon_id')::uuid;
  b uuid := ((select v from t_out where k = 'b')->>'salon_id')::uuid; begin
  if (r->>'accounts')::int <> 1 or (r->>'readers')::int <> 1 or (r->>'billing')::int <> 1 then raise exception 'FAIL: counts %', r; end if;
  if exists (select 1 from public.stripe_accounts where salon_id = a) then raise exception 'FAIL: sandbox account kept'; end if;
  if not exists (select 1 from public.stripe_accounts where salon_id = b and account_id = 'acct_live_mode') then raise exception 'FAIL: live account removed'; end if;
  if (select archived_at from public.card_readers where id = 'tmr_test_mode') is null then raise exception 'FAIL: sandbox reader not archived'; end if;
  if (select customer_id is not null or subscription_id is not null or status <> 'none' or card_last4 is not null or not livemode
        from public.salon_billing where salon_id = a) then raise exception 'FAIL: sandbox billing not cleared'; end if;
  if (select customer_id from public.salon_billing where salon_id = b) <> 'cus_live_mode' then raise exception 'FAIL: live billing touched'; end if;
end $$;

-- running it again clears nothing
do $$ declare r jsonb := public.stripe_mode_switch(true); begin
  if (r->>'accounts')::int + (r->>'readers')::int + (r->>'billing')::int <> 0 then raise exception 'FAIL: second run cleared %', r; end if;
end $$;

select 'stripe_mode ok';
rollback;
