-- Founder Admin → Speed (migration 20270308000001_speed_dashboard): a signed-in screen reports call times; a salon it
-- isn't in is dropped (kept as "no salon"); junk is skipped; only platform admins read admin_speed. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000b501', '14085550951', 'authenticated', 'authenticated'),  -- platform admin
  ('00000000-0000-0000-0000-00000000b502', '14085550952', 'authenticated', 'authenticated'),  -- salon owner
  ('00000000-0000-0000-0000-00000000b503', '14085550953', 'authenticated', 'authenticated');  -- someone else
insert into public.platform_admins (auth_user_id, note) values ('00000000-0000-0000-0000-00000000b501', 'test admin');
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b501","role":"authenticated"}', true);
insert into t_out select 'made', public.admin_create_salon('Speed Nails', 'CA', 'Sam Owner', '+14085550952');

-- owner: reports for their salon; bad names and bad values are skipped, values are capped
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b502","role":"authenticated","phone":"14085550952"}', true);
select public.claim_memberships();
do $$ declare s uuid := ((select v from t_out where k = 'made')->>'salon_id')::uuid; n int; begin
  n := public.speed_report(s, '[{"fn":"client_list","ms":[120,340,999999],"errors":1},{"fn":"DROP TABLE","ms":[1]},{"fn":"appt_list","ms":"x"}]'::jsonb);
  if n <> 1 then raise exception 'FAIL: expected 1 job saved, got %', n; end if;
  begin perform public.admin_speed(now() - interval '1 hour', now()); raise exception 'FAIL: owner read admin_speed';
  exception when insufficient_privilege then null; end;
end $$;

-- someone else naming that salon: saved without the salon
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b503","role":"authenticated","phone":"14085550953"}', true);
do $$ declare s uuid := ((select v from t_out where k = 'made')->>'salon_id')::uuid; begin
  perform public.speed_report(s, '[{"fn":"save_ticket","ms":[80]}]'::jsonb);
end $$;
reset role;
do $$ begin
  if (select max(ms[3]) from public.speed_samples where fn = 'client_list') <> 120000 then raise exception 'FAIL: ms not capped'; end if;
  if (select salon_id from public.speed_samples where fn = 'save_ticket' order by id desc limit 1) is not null then raise exception 'FAIL: outsider tagged a salon'; end if;
end $$;

-- signed out: refused
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin perform public.speed_report(null, '[]'::jsonb); raise exception 'FAIL: anon reported';
exception when insufficient_privilege then null; end $$;

-- admin reads it
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b501","role":"authenticated"}', true);
do $$ declare r jsonb := public.admin_speed(now() - interval '1 hour', now() + interval '1 minute'); begin
  if (r->'total'->>'calls')::int < 4 then raise exception 'FAIL: totals %', r->'total'; end if;
  if not exists (select 1 from jsonb_array_elements(r->'jobs') j where j->>'fn' = 'client_list' and (j->>'errors')::int = 1) then raise exception 'FAIL: jobs %', r->'jobs'; end if;
end $$;
rollback;
