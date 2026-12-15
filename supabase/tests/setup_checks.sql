-- Today setup checklist: the owner reads real counts after the 3-step setup (step 9 = finished, staff invited,
-- services kept, nothing paid yet); someone from another salon is refused. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fc01', '14085550941', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fc03', '14085550943', 'authenticated', 'authenticated');
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon, service_role;
insert into public.platform_admins (auth_user_id) values ('00000000-0000-0000-0000-00000000fc01'), ('00000000-0000-0000-0000-00000000fc03') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fc01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000043a1', 'ownerName', 'Mai', 'salonName', 'Checks Nails', 'state', 'CA', 'step', 2,
  'address', '1550 S Bascom Ave, Campbell, CA 95008',
  'services', jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-00000000435a', 'cat', 'Manicures', 'name', 'Regular manicure', 'minutes', 30, 'priceCents', 3000, 'on', true)),
  'staff', jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-00000000437a', 'name', 'Linh', 'phone', '+14085550977', 'role', 'tech'))));
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000043a1', 'ownerName', 'Mai', 'salonName', 'Checks Nails', 'state', 'CA', 'step', 9,
  'address', '1550 S Bascom Ave, Campbell, CA 95008'));
insert into t_out values ('owner', public.setup_checks('00000000-0000-0000-0000-0000000043a1'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fc03","role":"authenticated"}', true);
do $$ begin perform public.setup_checks('00000000-0000-0000-0000-0000000043a1'); raise exception 'FAIL stranger read'; exception when insufficient_privilege then null; end $$;
reset role;
do $$ declare r jsonb := (select v from t_out where k = 'owner'); begin
  if (r->>'setupStep')::int <> 9 then raise exception 'FAIL step %', r; end if;
  if (r->>'services')::int <> 1 then raise exception 'FAIL services %', r; end if;
  if (r->>'invited')::int <> 1 or (r->>'joined')::int <> 0 then raise exception 'FAIL staff %', r; end if;
  if (r->>'chargesEnabled')::boolean or (r->>'paidTickets')::int <> 0 or (r->>'closedDays')::int <> 0 then raise exception 'FAIL money %', r; end if;
  if (r->>'businessMissing')::int = 0 then raise exception 'FAIL business should be missing %', r; end if;
  raise notice 'PASS setup_checks';
end $$;
select 'PASS' as result;
rollback;
