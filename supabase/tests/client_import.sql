-- Client list import: owner imports rows; same phone = filled, never renamed; name-only twice = one client;
-- text permission never copied; a stranger is refused; undo archives only what this import added and keeps a client
-- who already has a booking; setup_checks counts clients. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000ec01', '14085550951', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000ec03', '14085550953', 'authenticated', 'authenticated');
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon, service_role;
insert into public.platform_admins (auth_user_id) values ('00000000-0000-0000-0000-00000000ec01'), ('00000000-0000-0000-0000-00000000ec03') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000ec01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000044a1', 'ownerName', 'Mai', 'salonName', 'Import Nails', 'state', 'CA', 'step', 9,
  'address', '1550 S Bascom Ave, Campbell, CA 95008'));
-- Already on file: Rosa with a phone, no email.
select public.client_save(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000044a1', 'name', 'Rosa D', 'phone', '+14085550199'));
insert into t_out values ('first', public.client_import('00000000-0000-0000-0000-0000000044a1', '00000000-0000-0000-0000-0000000044b1', jsonb_build_array(
  jsonb_build_object('name', 'Rosa Diaz', 'phone', '+14085550199', 'email', 'rosa@example.com'),
  jsonb_build_object('name', 'Mai Tran', 'phone', '+14085550123', 'birthday', '1990-05-14', 'notes', 'Almond short'),
  jsonb_build_object('name', 'Kim Le', 'phone', 'bad'),
  jsonb_build_object('name', '', 'phone', ''))));
insert into t_out values ('again', public.client_import('00000000-0000-0000-0000-0000000044a1', '00000000-0000-0000-0000-0000000044b2', jsonb_build_array(
  jsonb_build_object('name', 'kim le'))));
insert into t_out values ('checks', public.setup_checks('00000000-0000-0000-0000-0000000044a1'));
-- Mai gets a booking: undo must keep her.
reset role;
insert into public.appointments (id, salon_id, client_id, start_at, end_at)
select gen_random_uuid(), salon_id, id, now() + interval '1 day', now() + interval '1 day 1 hour' from public.clients where salon_id = '00000000-0000-0000-0000-0000000044a1' and phone = '+14085550123';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000ec01","role":"authenticated"}', true);
insert into t_out values ('undo', public.client_import_undo('00000000-0000-0000-0000-0000000044a1', '00000000-0000-0000-0000-0000000044b1'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000ec03","role":"authenticated"}', true);
do $$ begin perform public.client_import('00000000-0000-0000-0000-0000000044a1', gen_random_uuid(), '[]'); raise exception 'FAIL stranger import'; exception when insufficient_privilege then null; end $$;
reset role;
do $$ declare a jsonb := (select v from t_out where k = 'first'); b jsonb := (select v from t_out where k = 'again');
  c jsonb := (select v from t_out where k = 'checks'); u jsonb := (select v from t_out where k = 'undo'); s uuid := '00000000-0000-0000-0000-0000000044a1'; begin
  if (a->>'added')::int <> 2 or (a->>'matched')::int <> 1 or (a->>'filled')::int <> 1 then raise exception 'FAIL first %', a; end if;
  if (b->>'added')::int <> 0 or (b->>'matched')::int <> 1 then raise exception 'FAIL name-only twice %', b; end if;
  if (select name from public.clients where salon_id = s and phone = '+14085550199') <> 'Rosa D' then raise exception 'FAIL renamed'; end if;
  if (select email from public.clients where salon_id = s and phone = '+14085550199') <> 'rosa@example.com' then raise exception 'FAIL email not filled'; end if;
  if exists (select 1 from public.clients where salon_id = s and texts_ok) then raise exception 'FAIL texts_ok copied'; end if;
  if (select phone from public.clients where salon_id = s and name = 'Kim Le') is not null then raise exception 'FAIL bad phone kept'; end if;
  if (c->>'clients')::int <> 3 then raise exception 'FAIL setup clients %', c; end if;
  if (u->>'removed')::int <> 1 or (u->>'kept')::int <> 1 then raise exception 'FAIL undo %', u; end if;
  if (select archived_at from public.clients where salon_id = s and name = 'Kim Le') is null then raise exception 'FAIL Kim not archived'; end if;
  if (select archived_at from public.clients where salon_id = s and phone = '+14085550199') is not null then raise exception 'FAIL Rosa archived'; end if;
  if (select count(*) from public.audit_log where salon_id = s and action in ('client.imported', 'client.import_undone')) <> 3 then raise exception 'FAIL audit'; end if;
  raise notice 'PASS client_import';
end $$;
select 'PASS' as result;
rollback;
