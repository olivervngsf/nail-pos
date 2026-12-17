-- Speed fix B1: the calendar asks only for bookings that changed. appt_changes = same booking as appt_list,
-- "changed since" uses the SERVER's clock (an offline edit with an old device time still counts), ids = every
-- booking in range, another salon sees nothing. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fc01', '14085550701', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fc02', '14085550702', 'authenticated', 'authenticated');
insert into public.platform_admins (auth_user_id) values ('00000000-0000-0000-0000-00000000fc01');
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fc01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000020a1', 'ownerName', 'Mai', 'salonName', 'Change Nails', 'state', 'CA', 'step', 9,
  'staff', jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-00000000207f', 'name', 'Kim', 'phone', '+14085550702', 'role', 'tech'))));
select public.appt_save(jsonb_build_object('id', '00000000-0000-0000-0000-0000000020b1', 'salonId', '00000000-0000-0000-0000-0000000020a1',
  'start', now() + interval '1 hour', 'end', now() + interval '2 hours', 'staffId', '00000000-0000-0000-0000-00000000207f',
  'client', jsonb_build_object('phone', '+14085550142', 'name', 'Lan Tran'),
  'services', jsonb_build_array(jsonb_build_object('name', 'Gel manicure', 'minutes', 60, 'cents', 4500)), 'source', 'phone',
  'updatedAt', now() - interval '3 hours'));  -- made offline 3 hours ago, arrives now
insert into t_out values ('full', public.appt_changes('00000000-0000-0000-0000-0000000020a1', now() - interval '1 day', now() + interval '1 day', null));
insert into t_out values ('list', public.appt_list('00000000-0000-0000-0000-0000000020a1', now() - interval '1 day', now() + interval '1 day'));
insert into t_out values ('recent', public.appt_changes('00000000-0000-0000-0000-0000000020a1', now() - interval '1 day', now() + interval '1 day', now() - interval '1 minute'));
insert into t_out values ('none', public.appt_changes('00000000-0000-0000-0000-0000000020a1', now() - interval '1 day', now() + interval '1 day', now()));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fc02","role":"authenticated"}', true);
insert into t_out values ('stranger', public.appt_changes('00000000-0000-0000-0000-0000000020a1', now() - interval '1 day', now() + interval '1 day', null));
reset role;

do $$ declare o jsonb; begin
  select jsonb_object_agg(k, v) into o from t_out;
  if o->'full'->'rows' <> o->'list' then raise exception 'FAIL: appt_changes full <> appt_list'; end if;
  if jsonb_array_length(o->'full'->'rows') <> 1 then raise exception 'FAIL: full should have 1 row: %', o->'full'; end if;
  if jsonb_array_length(o->'recent'->'rows') <> 1 then raise exception 'FAIL: offline edit (old device time) missed by "changed since"'; end if;
  if jsonb_array_length(o->'none'->'rows') <> 0 then raise exception 'FAIL: nothing changed but rows came back'; end if;
  if o->'none'->'ids' <> '["00000000-0000-0000-0000-0000000020b1"]'::jsonb then raise exception 'FAIL: ids should list every booking in range: %', o->'none'->'ids'; end if;
  if o->'none'->>'at' is null then raise exception 'FAIL: no server time'; end if;
  if jsonb_array_length(o->'stranger'->'rows') <> 0 or jsonb_array_length(o->'stranger'->'ids') <> 0 then raise exception 'FAIL: another person saw the salon'; end if;
  raise notice 'appt_changes: all checks passed';
end $$;
rollback;
