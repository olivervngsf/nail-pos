-- Tech booking powers: a tech changes + cancels own bookings (time, service), never another tech's; a paid ticket locks
-- the booking ("paid"); the owner turns each power off in Roles (tech.book / tech.edit / tech.cancel) and the database
-- follows; the owner (desk) is never limited; my_slots shows the booking's own time as free when moving it. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fb01', '14085550951', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fb02', '14085550952', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fb03', '14085550953', 'authenticated', 'authenticated');
create temp table t_out (k text primary key, v text);
grant all on t_out to authenticated, anon;
create function pg_temp.try(k text, q text) returns void language plpgsql as $$
declare r text;
begin
  execute q into r; insert into t_out values (k, r);
exception when others then insert into t_out values (k, 'ERR ' || sqlerrm);
end $$;
grant execute on all functions in schema pg_temp to authenticated;

insert into public.platform_admins (auth_user_id) values ('00000000-0000-0000-0000-00000000fb01') on conflict do nothing;  -- salons are invite-only
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fb01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-00000000b0a1', 'ownerName', 'Mai', 'salonName', 'Power Nails', 'state', 'CA', 'step', 9,
  'hours', (select jsonb_agg(jsonb_build_object('on', true, 'open', '09:00', 'close', '19:00')) from generate_series(1, 7)),
  'services', jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0c1', 'cat', 'Hands', 'name', 'Gel manicure', 'minutes', 45, 'priceCents', 4500, 'on', true),
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0c2', 'cat', 'Feet', 'name', 'Spa pedicure', 'minutes', 60, 'priceCents', 3500, 'on', true)),
  'staff', jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000b07a', 'name', 'Linh', 'phone', '+14085550952', 'role', 'tech'),
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000b07b', 'name', 'Kim', 'phone', '+14085550953', 'role', 'tech'))));

-- Linh books 2 clients + Kim books 1, three days out
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fb02","role":"authenticated"}', true);
select public.claim_memberships();
select public.staff_book(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e1', 'salonId', '00000000-0000-0000-0000-00000000b0a1',
  'phone', '+14085550199', 'name', 'Linda', 'serviceIds', jsonb_build_array('00000000-0000-0000-0000-00000000b0c2'), 'day', current_date + 3, 'start', 600));
select public.staff_book(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e2', 'salonId', '00000000-0000-0000-0000-00000000b0a1',
  'phone', '+14085550198', 'name', 'Anna', 'serviceIds', jsonb_build_array('00000000-0000-0000-0000-00000000b0c1'), 'day', current_date + 3, 'start', 720));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fb03","role":"authenticated"}', true);
select public.claim_memberships();
select public.staff_book(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e3', 'salonId', '00000000-0000-0000-0000-00000000b0a1',
  'phone', '+14085550197', 'name', 'Tom', 'serviceIds', jsonb_build_array('00000000-0000-0000-0000-00000000b0c1'), 'day', current_date + 3, 'start', 600));

-- Linh: slots with her own booking left out include 10:00; move to 11:00 + manicure; can't touch Kim's; cancel Anna
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fb02","role":"authenticated"}', true);
select pg_temp.try('slots_skip', format($q$select (public.my_slots('00000000-0000-0000-0000-00000000b0a1', %L, 60, '00000000-0000-0000-0000-00000000b0e1') @> '[600]')::text$q$, current_date + 3));
select pg_temp.try('slots_plain', format($q$select (public.my_slots('00000000-0000-0000-0000-00000000b0a1', %L, 60) @> '[600]')::text$q$, current_date + 3));
select pg_temp.try('taken', format($q$select public.staff_appt_change(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e1', 'day', %L, 'start', 690))->>'reason'$q$, current_date + 3));
select pg_temp.try('move', format($q$select public.staff_appt_change(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e1', 'day', %L, 'start', 660,
  'serviceIds', jsonb_build_array('00000000-0000-0000-0000-00000000b0c1')))->>'ok'$q$, current_date + 3));
select pg_temp.try('not_mine', format($q$select public.staff_appt_change(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e3', 'day', %L, 'start', 900))::text$q$, current_date + 3));
select pg_temp.try('not_mine_cancel', $q$select public.staff_appt_cancel('00000000-0000-0000-0000-00000000b0e3')::text$q$);
select pg_temp.try('cancel', $q$select public.staff_appt_cancel('00000000-0000-0000-0000-00000000b0e2')->>'ok'$q$);
reset role;

-- the desk opened a ticket for Linda and it got paid → locked for Linh
insert into public.tickets (id, salon_id, number, status) values ('00000000-0000-0000-0000-00000000b071', '00000000-0000-0000-0000-00000000b0a1', 9001, 'paid');
update public.appointments set ticket_id = '00000000-0000-0000-0000-00000000b071' where id = '00000000-0000-0000-0000-00000000b0e1';
set local role authenticated;
select pg_temp.try('paid_change', format($q$select public.staff_appt_change(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e1', 'day', %L, 'start', 840))->>'reason'$q$, current_date + 3));
select pg_temp.try('paid_cancel', $q$select public.staff_appt_cancel('00000000-0000-0000-0000-00000000b0e1')->>'reason'$q$);
select pg_temp.try('tech_save_roles', $q$select public.role_perms_save('00000000-0000-0000-0000-00000000b0a1', '{"tech":{"tech.book":true}}')::text$q$);

-- owner turns booking + cancelling off for techs
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fb01","role":"authenticated"}', true);
select pg_temp.try('junk', $q$select public.role_perms_save('00000000-0000-0000-0000-00000000b0a1', '{"tech":{"ok.refund":true}}')::text$q$);
select pg_temp.try('saved', $q$select public.role_perms_save('00000000-0000-0000-0000-00000000b0a1', '{"tech":{"tech.book":false,"tech.edit":true,"tech.cancel":false}}')::text$q$);
select pg_temp.try('owner_book', format($q$select public.staff_book(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e9', 'salonId', '00000000-0000-0000-0000-00000000b0a1',
  'phone', '+14085550190', 'name', 'Owner pick', 'serviceIds', jsonb_build_array('00000000-0000-0000-0000-00000000b0c1'), 'day', %L, 'start', 600))->>'reason'$q$, current_date + 4));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fb03","role":"authenticated"}', true);
select pg_temp.try('off_book', format($q$select public.staff_book(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e4', 'salonId', '00000000-0000-0000-0000-00000000b0a1',
  'phone', '+14085550196', 'name', 'Nope', 'serviceIds', jsonb_build_array('00000000-0000-0000-0000-00000000b0c1'), 'day', %L, 'start', 900))->>'reason'$q$, current_date + 3));
select pg_temp.try('off_cancel', $q$select public.staff_appt_cancel('00000000-0000-0000-0000-00000000b0e3')->>'reason'$q$);
select pg_temp.try('on_edit', format($q$select public.staff_appt_change(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e3', 'day', %L, 'start', 900))->>'ok'$q$, current_date + 3));
-- Per tech (Dec 13): column stays off, Kim gets Book back for herself; Linh's switch equals the column (dropped);
-- a person who isn't a tech of this salon is refused.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fb01","role":"authenticated"}', true);
select pg_temp.try('own_saved', $q$select public.role_perms_save('00000000-0000-0000-0000-00000000b0a1',
  '{"tech":{"tech.book":false,"tech.cancel":false},"techs":{"00000000-0000-0000-0000-00000000b07b":{"tech.book":true},"00000000-0000-0000-0000-00000000b07a":{"tech.cancel":false}}}')::text$q$);
select pg_temp.try('own_junk', $q$select public.role_perms_save('00000000-0000-0000-0000-00000000b0a1', '{"techs":{"00000000-0000-0000-0000-0000000000ff":{"tech.book":true}}}')::text$q$);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fb03","role":"authenticated"}', true);
select pg_temp.try('own_book', format($q$select public.staff_book(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e5', 'salonId', '00000000-0000-0000-0000-00000000b0a1',
  'phone', '+14085550197', 'name', 'Kim own', 'serviceIds', jsonb_build_array('00000000-0000-0000-0000-00000000b0c1'), 'day', %L, 'start', 1020))->>'ok'$q$, current_date + 3));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fb02","role":"authenticated"}', true);
select pg_temp.try('own_other', format($q$select public.staff_book(jsonb_build_object('id', '00000000-0000-0000-0000-00000000b0e6', 'salonId', '00000000-0000-0000-0000-00000000b0a1',
  'phone', '+14085550198', 'name', 'Linh still off', 'serviceIds', jsonb_build_array('00000000-0000-0000-0000-00000000b0c1'), 'day', %L, 'start', 1020))->>'reason'$q$, current_date + 3));
reset role;

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out); s uuid := '00000000-0000-0000-0000-00000000b0a1'; a public.appointments;
begin
  if o->>'slots_skip' <> 'true' then raise exception 'FAIL moving: own time should show as free: %', o; end if;
  if o->>'slots_plain' <> 'false' then raise exception 'FAIL plain slots should hide the booked time'; end if;
  if o->>'taken' <> 'taken' then raise exception 'FAIL overlap with own 12:00 booking should be taken: %', o->>'taken'; end if;
  if o->>'move' <> 'true' then raise exception 'FAIL move: %', o->>'move'; end if;
  select * into a from public.appointments where id = '00000000-0000-0000-0000-00000000b0e1';
  if a.services->0->>'name' <> 'Gel manicure' or (extract(epoch from a.end_at - a.start_at) / 60)::int <> 45 then raise exception 'FAIL new service not saved: %', a.services; end if;
  if o->>'not_mine' not like 'ERR%not allowed%' or o->>'not_mine_cancel' not like 'ERR%not allowed%' then raise exception 'FAIL touched another tech booking: %', o; end if;
  if o->>'cancel' <> 'true' or (select status from public.appointments where id = '00000000-0000-0000-0000-00000000b0e2') <> 'canceled' then raise exception 'FAIL cancel'; end if;
  if o->>'paid_change' <> 'paid' or o->>'paid_cancel' <> 'paid' then raise exception 'FAIL paid should lock: %', o; end if;
  if o->>'tech_save_roles' not like 'ERR%Only the owner%' then raise exception 'FAIL tech changed powers'; end if;
  if o->>'junk' not like 'ERR%Unknown role%' then raise exception 'FAIL junk tech key accepted'; end if;
  if (o->>'saved')::jsonb <> '{"tech":{"tech.book":false,"tech.cancel":false}}'::jsonb then
    raise exception 'FAIL saved: %', o->>'saved'; end if;
  if coalesce(o->>'owner_book', '') = 'off' then raise exception 'FAIL owner should never be limited by tech switches'; end if;
  if o->>'off_book' <> 'off' or o->>'off_cancel' <> 'off' then raise exception 'FAIL switch off not enforced: %', o; end if;
  if o->>'on_edit' <> 'true' then raise exception 'FAIL edit still on: %', o->>'on_edit'; end if;
  if (select count(*) from public.audit_log where salon_id = s and action in ('booking.tech_change', 'booking.tech_cancel')) <> 3 then raise exception 'FAIL audit rows'; end if;
  if public._role_can(s, 'tech', 'ok.discount') then raise exception 'FAIL techs never OK'; end if;
  if o->>'own_saved' is null or (o->>'own_saved')::jsonb->'techs' <> '{"00000000-0000-0000-0000-00000000b07b":{"tech.book":true}}'::jsonb then
    raise exception 'FAIL per-tech save: %', o->>'own_saved'; end if;
  if o->>'own_junk' not like 'ERR%Not a tech%' then raise exception 'FAIL non-tech id accepted: %', o->>'own_junk'; end if;
  if o->>'own_book' <> 'true' then raise exception 'FAIL Kim own switch should let her book: %', o->>'own_book'; end if;
  if not exists (select 1 from public.audit_log where salon_id = s and action = 'booking.tech_book' and detail->>'id' = '00000000-0000-0000-0000-00000000b0e5')
    then raise exception 'FAIL a tech booking from the phone is not logged'; end if;
  if o->>'own_other' <> 'off' then raise exception 'FAIL Linh should still follow the column: %', o->>'own_other'; end if;
  raise notice 'OK tech_booking_powers';
end $$;
rollback;
