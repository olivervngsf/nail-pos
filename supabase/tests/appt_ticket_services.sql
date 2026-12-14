-- Booking = ticket once a ticket exists (Dec 14): the tech adds a service on the phone after Start; the calendar (appt_list)
-- and the tech app (my_appts) must show the ticket's services, not the old booked copy. A booking with no ticket keeps
-- its own services. Removed lines don't count. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fe01', '14085557101', 'authenticated', 'authenticated'),   -- owner at the desk
  ('00000000-0000-0000-0000-00000000fe02', '14085557102', 'authenticated', 'authenticated');   -- Linh, tech
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon;
insert into public.platform_admins (auth_user_id) select id from auth.users on conflict do nothing;  -- salons are invite-only
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000095a1', 'ownerName', 'Mai', 'salonName', 'Match Nails', 'state', 'CA', 'step', 9,
  'staff', jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-00000000958a', 'name', 'Linh', 'phone', '+14085557102', 'role', 'tech'))));
reset role;
insert into public.tickets (id, salon_id, number, client_name, created_at)
  values ('00000000-0000-0000-0000-0000000095c1', '00000000-0000-0000-0000-0000000095a1', 1, 'Trang', now());
insert into public.ticket_lines (id, ticket_id, salon_id, kind, staff_id, name, minutes, amount_cents, sort, removed_at) values
  ('00000000-0000-0000-0000-0000000096a1', '00000000-0000-0000-0000-0000000095c1', '00000000-0000-0000-0000-0000000095a1', 'service', '00000000-0000-0000-0000-00000000958a', 'Organic spa pedicure', 75, 8500, 1, null),
  ('00000000-0000-0000-0000-0000000096a2', '00000000-0000-0000-0000-0000000095c1', '00000000-0000-0000-0000-0000000095a1', 'service', '00000000-0000-0000-0000-00000000958a', 'Regular spa pedicure', 45, 3800, 2, null),
  ('00000000-0000-0000-0000-0000000096a3', '00000000-0000-0000-0000-0000000095c1', '00000000-0000-0000-0000-0000000095a1', 'service', '00000000-0000-0000-0000-00000000958a', 'Gel polish', 30, 2500, 3, now()),
  ('00000000-0000-0000-0000-0000000096a4', '00000000-0000-0000-0000-0000000095c1', '00000000-0000-0000-0000-0000000095a1', 'tip', '00000000-0000-0000-0000-00000000958a', 'Cash tip', 0, 1000, 4, null);
insert into public.appointments (id, salon_id, staff_id, start_at, end_at, status, source, client_name, services, ticket_id) values
  ('00000000-0000-0000-0000-0000000097a1', '00000000-0000-0000-0000-0000000095a1', '00000000-0000-0000-0000-00000000958a',
   now() - interval '30 minutes', now() + interval '45 minutes', 'arrived', 'staff_phone', 'Trang',
   '[{"name":"Organic spa pedicure","cents":8500,"minutes":75}]'::jsonb, '00000000-0000-0000-0000-0000000095c1'),
  ('00000000-0000-0000-0000-0000000097a2', '00000000-0000-0000-0000-0000000095a1', '00000000-0000-0000-0000-00000000958a',
   now() + interval '2 hours', now() + interval '3 hours', 'booked', 'phone', 'Lan',
   '[{"name":"Gel manicure","cents":4500,"minutes":60}]'::jsonb, null);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe01","role":"authenticated"}', true);
insert into t_out values ('desk', public.appt_list('00000000-0000-0000-0000-0000000095a1', now() - interval '1 day', now() + interval '1 day'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe02","role":"authenticated"}', true);
select public.claim_memberships();
insert into t_out values ('tech', public.my_appts('00000000-0000-0000-0000-0000000095a1', now() - interval '1 day', now() + interval '1 day'));
reset role;

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out); src text; a jsonb;
begin
  foreach src in array array['desk', 'tech'] loop
    a := (select e from jsonb_array_elements(o->src) e where e->>'id' = '00000000-0000-0000-0000-0000000097a1');
    if jsonb_array_length(a->'services') <> 2 or a->'services'->1->>'name' <> 'Regular spa pedicure'
       or (select sum((s->>'cents')::int) from jsonb_array_elements(a->'services') s) <> 12300
    then raise exception 'FAIL % booking with ticket should show the ticket (2 services, $123): %', src, a->'services'; end if;
    a := (select e from jsonb_array_elements(o->src) e where e->>'id' = '00000000-0000-0000-0000-0000000097a2');
    if a->'services'->0->>'name' <> 'Gel manicure' then raise exception 'FAIL % booking with no ticket keeps its services: %', src, a->'services'; end if;
  end loop;
  raise notice 'PASS appt_ticket_services';
end $$;
rollback;
