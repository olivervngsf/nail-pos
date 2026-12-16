-- Practice $1 ticket (onboarding part 5): the owner marks practice done once; setup_checks says practiceDone,
-- still 0 paid tickets (the practice ticket never reaches the server); a stranger can't mark it. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fd71', '14085550971', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fd73', '14085550973', 'authenticated', 'authenticated');
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon, service_role;
insert into public.platform_admins (auth_user_id) values ('00000000-0000-0000-0000-00000000fd71') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd71","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000047a1', 'ownerName', 'Mai', 'salonName', 'Practice Nails', 'state', 'CA', 'step', 9,
  'address', '1550 S Bascom Ave, Campbell, CA 95008'));
insert into t_out values ('before', public.setup_checks('00000000-0000-0000-0000-0000000047a1'));
select public.setup_practice_done('00000000-0000-0000-0000-0000000047a1');
select public.setup_practice_done('00000000-0000-0000-0000-0000000047a1'); -- twice = same, keeps the first time
insert into t_out values ('after', public.setup_checks('00000000-0000-0000-0000-0000000047a1'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd73","role":"authenticated"}', true);
do $$ begin perform public.setup_practice_done('00000000-0000-0000-0000-0000000047a1'); raise exception 'FAIL stranger marked'; exception when insufficient_privilege then null; end $$;
reset role;
do $$ declare b jsonb := (select v from t_out where k = 'before'); a jsonb := (select v from t_out where k = 'after'); begin
  if (b->>'practiceDone')::boolean then raise exception 'FAIL practice before %', b; end if;
  if not (a->>'practiceDone')::boolean then raise exception 'FAIL practice after %', a; end if;
  if (a->>'paidTickets')::int <> 0 then raise exception 'FAIL practice made a sale %', a; end if;
  raise notice 'PASS setup_practice';
end $$;
select 'PASS' as result;
rollback;
