-- Onboarding part 5: Founder Admin fills hours, menu + team before the owner joins; the owner's setup reads them back.
-- Non-admins are refused, a second save replaces the menu/team (removed rows archived), and once the owner joined
-- the admin can't change it any more. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fe01', '14085550971', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fe02', '14085550972', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fe03', '14085550973', 'authenticated', 'authenticated');
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon, service_role;
insert into public.platform_admins (auth_user_id) values ('00000000-0000-0000-0000-00000000fe01') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe01","role":"authenticated"}', true);
insert into t_out select 'made', public.admin_create_salon('Prefill Nails', 'CA', 'Mai Tran', '+14085550972', null, '{}'::jsonb);
insert into t_out select 'first', public.admin_prefill_setup((select (v->>'salon_id')::uuid from t_out where k = 'made'), jsonb_build_object(
  'hours', (select jsonb_agg(jsonb_build_object('on', d < 6, 'open', '09:30', 'close', '19:00')) from generate_series(0, 6) d),
  'services', jsonb_build_array(
    jsonb_build_object('cat', 'Pedicures', 'name', 'Spa pedicure', 'minutes', 45, 'priceCents', 4000),
    jsonb_build_object('cat', 'Manicures', 'name', 'Gel manicure', 'minutes', 40, 'priceCents', 4500, 'priceFrom', true),
    jsonb_build_object('cat', 'Manicures', 'name', '', 'minutes', 40, 'priceCents', 100)),
  'staff', jsonb_build_array(
    jsonb_build_object('name', 'Kim Le', 'phone', '+14085550981', 'role', 'tech', 'payType', 'commission', 'commissionPct', 60),
    jsonb_build_object('name', 'Anh Vo', 'phone', '+14085550982', 'role', 'front_desk'))));
-- second save: keep the pedicure (same id), drop the gel, drop Anh
insert into t_out select 'second', public.admin_prefill_setup((select (v->>'salon_id')::uuid from t_out where k = 'made'), jsonb_build_object(
  'services', jsonb_build_array((select s from jsonb_array_elements((select v->'services' from t_out where k = 'first')) s where s->>'name' = 'Spa pedicure')),
  'staff', jsonb_build_array((select s from jsonb_array_elements((select v->'staff' from t_out where k = 'first')) s where s->>'name' = 'Kim Le'))));
do $$ begin perform public.admin_prefill_setup((select (v->>'salon_id')::uuid from t_out where k = 'made'), '{"hours":[]}'::jsonb); raise exception 'FAIL 0 days'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end $$;
do $$ begin perform public.admin_prefill_setup((select (v->>'salon_id')::uuid from t_out where k = 'made'), '{"staff":[{"name":"X","phone":"555","role":"tech"}]}'::jsonb); raise exception 'FAIL bad phone'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end $$;
-- a stranger can't save or read
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe03","role":"authenticated"}', true);
do $$ begin perform public.admin_prefill_setup((select (v->>'salon_id')::uuid from t_out where k = 'made'), '{}'::jsonb); raise exception 'FAIL stranger saved'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end $$;
do $$ begin perform public.admin_setup_get((select (v->>'salon_id')::uuid from t_out where k = 'made')); raise exception 'FAIL stranger read'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end $$;
-- the owner joins and sees it all in setup
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe02","role":"authenticated"}', true);
select public.redeem_invite((select v->>'code' from t_out where k = 'made'));
insert into t_out values ('owner', public.setup_prefill((select (v->>'salon_id')::uuid from t_out where k = 'made')));
-- now the admin is locked out
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe01","role":"authenticated"}', true);
do $$ begin perform public.admin_prefill_setup((select (v->>'salon_id')::uuid from t_out where k = 'made'), '{}'::jsonb); raise exception 'FAIL saved after owner joined'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end $$;
reset role;
do $$ declare f jsonb := (select v from t_out where k = 'first'); s jsonb := (select v from t_out where k = 'second'); o jsonb := (select v from t_out where k = 'owner'); begin
  if jsonb_array_length(f->'hours') <> 7 or f->'hours'->0->>'open' <> '09:30' or (f->'hours'->6->>'on')::boolean then raise exception 'FAIL hours %', f->'hours'; end if;
  if jsonb_array_length(f->'services') <> 2 or f->'services'->1->>'name' <> 'Gel manicure' or not (f->'services'->1->>'priceFrom')::boolean then raise exception 'FAIL services %', f->'services'; end if;
  if jsonb_array_length(f->'staff') <> 2 or f->'staff'->0->>'role' <> 'tech' or f->'staff'->0->>'payType' <> 'commission' then raise exception 'FAIL staff %', f->'staff'; end if;
  if (f->>'owner_joined')::boolean then raise exception 'FAIL owner joined too early'; end if;
  if jsonb_array_length(s->'services') <> 1 or jsonb_array_length(s->'staff') <> 1 or jsonb_array_length(s->'hours') <> 7 then raise exception 'FAIL second save %', s; end if;
  if o->'services'->0->>'name' <> 'Spa pedicure' or o->'staff'->0->>'name' <> 'Kim Le' or o->'hours'->0->>'open' <> '09:30' then raise exception 'FAIL owner read %', o; end if;
  if (select count(*) from public.audit_log where action = 'setup.prefilled' and salon_id = (select (v->>'salon_id')::uuid from t_out where k = 'made')) <> 2 then raise exception 'FAIL audit'; end if;
  raise notice 'PASS admin_prefill_setup';
end $$;
select 'PASS' as result;
rollback;
