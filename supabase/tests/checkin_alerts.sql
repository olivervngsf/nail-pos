-- Check-in alerts: the desk marks a client here → the booked tech gets an alert (front desk too: "any client" default);
-- a tech who turned it off gets none; only I can mark mine seen; the desk sees who was told. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000ce01', '14085556001', 'authenticated', 'authenticated'),   -- owner
  ('00000000-0000-0000-0000-00000000ce02', '14085556002', 'authenticated', 'authenticated'),   -- tech Kim
  ('00000000-0000-0000-0000-00000000ce03', '14085556003', 'authenticated', 'authenticated'),   -- tech Lan (alerts off)
  ('00000000-0000-0000-0000-00000000ce04', '14085556004', 'authenticated', 'authenticated');   -- front desk
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon;
insert into public.platform_admins (auth_user_id) values ('00000000-0000-0000-0000-00000000ce01');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000ce01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000081a1', 'ownerName', 'Mai', 'salonName', 'Alert Nails', 'state', 'CA', 'step', 9,
  'staff', jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000818a', 'name', 'Kim', 'phone', '+14085556002', 'role', 'tech'),
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000818b', 'name', 'Lan', 'phone', '+14085556003', 'role', 'tech'),
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000818c', 'name', 'Hanh', 'phone', '+14085556004', 'role', 'front_desk'))));
-- owner: texting = "want" (never sent), bad role dropped
select public.checkin_settings_save('00000000-0000-0000-0000-0000000081a1', '{"roles":{"tech":{"any":false},"boss":{"mine":true}},"sms":"want"}');
-- Lan turns her own alerts off
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000ce03","role":"authenticated"}', true);
select public.claim_memberships();
select public.my_alert_prefs_save('00000000-0000-0000-0000-0000000081a1', '{"mine":false,"junk":1}');
reset role;
-- bookings for Kim + Lan, then the desk marks both here
insert into public.appointments (id, salon_id, client_name, staff_id, start_at, end_at, services, status, source) values
  ('00000000-0000-0000-0000-0000000081e1', '00000000-0000-0000-0000-0000000081a1', 'Sara', '00000000-0000-0000-0000-00000000818a', now() + interval '10 minutes', now() + interval '55 minutes', '[{"name":"Gel manicure","minutes":45,"cents":4500}]', 'confirmed', 'desk'),
  ('00000000-0000-0000-0000-0000000081e2', '00000000-0000-0000-0000-0000000081a1', 'Jen', '00000000-0000-0000-0000-00000000818b', now() + interval '10 minutes', now() + interval '55 minutes', '[]', 'booked', 'desk');
update public.appointments set arrived_at = now() where id in ('00000000-0000-0000-0000-0000000081e1', '00000000-0000-0000-0000-0000000081e2');
update public.appointments set arrived_at = now() where id = '00000000-0000-0000-0000-0000000081e1'; -- again: no second alert
set local role authenticated;
-- Kim sees hers, marks it seen; Lan sees none
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000ce02","role":"authenticated"}', true);
select public.claim_memberships();
insert into t_out select 'kim', coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.my_alerts() a;
insert into t_out values ('kim_seen', to_jsonb(public.my_alerts_seen(array(select id from public.my_alerts()))));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000ce03","role":"authenticated"}', true);
insert into t_out select 'lan', coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.my_alerts() a;
-- front desk: "any client" by default = both bookings; can't mark Kim's
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000ce04","role":"authenticated"}', true);
select public.claim_memberships();
insert into t_out select 'desk', coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.my_alerts() a;
insert into t_out select 'told', coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.checkin_alerts_day('00000000-0000-0000-0000-0000000081a1', now() - interval '1 hour', now() + interval '1 hour') a;
do $$ begin
  begin perform public.checkin_settings_save('00000000-0000-0000-0000-0000000081a1', '{"sms":"want"}'); insert into t_out values ('desk_save', 'true');
  exception when others then insert into t_out values ('desk_save', 'false'); end;
end $$;
reset role;
insert into t_out values ('salon', (select checkin_alerts from public.salons where id = '00000000-0000-0000-0000-0000000081a1')),
  ('lan_prefs', (select alert_prefs from public.memberships where id = '00000000-0000-0000-0000-00000000818b'));
do $$ declare o jsonb := (select jsonb_object_agg(k, v) from t_out); begin
  if jsonb_array_length(o->'kim') <> 1 or o->'kim'->0->>'client_name' <> 'Sara' or o->'kim'->0->>'services' <> 'Gel manicure' then raise exception 'FAIL kim: %', o->'kim'; end if;
  if (o->>'kim_seen')::int <> 1 then raise exception 'FAIL kim seen: %', o->'kim_seen'; end if;
  if jsonb_array_length(o->'lan') <> 0 then raise exception 'FAIL lan turned it off but got %', o->'lan'; end if;
  if jsonb_array_length(o->'desk') <> 2 then raise exception 'FAIL desk any-client: %', o->'desk'; end if;
  if not exists (select 1 from jsonb_array_elements(o->'told') x where x->>'name' = 'Kim' and x->>'seen_at' is not null) then raise exception 'FAIL told: %', o->'told'; end if;
  if (o->>'desk_save')::boolean then raise exception 'FAIL front desk changed salon alerts'; end if;
  if o->'salon' <> '{"roles":{"tech":{"any":false}},"sms":"want"}'::jsonb then raise exception 'FAIL salon: %', o->'salon'; end if;
  if o->'lan_prefs' <> '{"mine":false}'::jsonb then raise exception 'FAIL lan prefs: %', o->'lan_prefs'; end if;
  raise notice 'PASS checkin_alerts';
end $$;
rollback;
