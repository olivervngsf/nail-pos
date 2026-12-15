-- Onboarding part 1: the invite carries the facts from the call. Admin adds a salon with salon phone + address,
-- the open invite shows the owner's phone (used invites don't), the owner's setup starts filled in, a stranger gets nothing. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fd01', '14085550951', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fd02', '14085550952', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fd03', '14085550953', 'authenticated', 'authenticated');
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon, service_role;
insert into public.platform_admins (auth_user_id) values ('00000000-0000-0000-0000-00000000fd01') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd01","role":"authenticated"}', true);
insert into t_out select 'made', public.admin_create_salon('Facts Nails', 'NV', 'Lan Nguyen', '+14085550952', 'lan@example.com',
  jsonb_build_object('phone', '+14085550999', 'address', '1550 S Bascom Ave, Campbell, CA 95008'));
do $$ begin perform public.admin_create_salon('Bad', 'CA', 'X', '+14085550960', null, '{"phone":"555"}'::jsonb); raise exception 'FAIL bad salon phone'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end $$;
set local role anon;
insert into t_out select 'open', to_jsonb(g) from public.get_invite((select v->>'code' from t_out where k = 'made')) g;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd03","role":"authenticated"}', true);
insert into t_out values ('stranger', coalesce(public.setup_prefill((select (v->>'salon_id')::uuid from t_out where k = 'made')), 'null'::jsonb));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd02","role":"authenticated"}', true);
select public.redeem_invite((select v->>'code' from t_out where k = 'made'));
insert into t_out values ('owner', public.setup_prefill((select (v->>'salon_id')::uuid from t_out where k = 'made')));
insert into t_out select 'used', to_jsonb(g) from public.get_invite((select v->>'code' from t_out where k = 'made')) g;
reset role;
do $$ declare o jsonb := (select v from t_out where k = 'open'); u jsonb := (select v from t_out where k = 'used');
  p jsonb := (select v from t_out where k = 'owner'); x jsonb := (select v from t_out where k = 'stranger'); begin
  if o->>'status' <> 'open' or o->>'phone' <> '+14085550952' or o->>'display_name' <> 'Lan Nguyen' then raise exception 'FAIL open invite %', o; end if;
  if u->>'status' <> 'used' or u->>'phone' is not null then raise exception 'FAIL used invite shows phone %', u; end if;
  if p->>'name' <> 'Facts Nails' or p->>'phone' <> '+14085550999' or p->>'address' not like '1550 S Bascom%' or p->>'state' <> 'NV'
    or p->>'owner_name' <> 'Lan Nguyen' or p->>'owner_email' <> 'lan@example.com' then raise exception 'FAIL prefill %', p; end if;
  if x <> 'null'::jsonb then raise exception 'FAIL stranger got %', x; end if;
  raise notice 'PASS invite_facts';
end $$;
select 'PASS' as result;
rollback;
