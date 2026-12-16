-- Booking moved in Activity (Dec 15): every new time / new tech is kept by a trigger; the mover never sees their own
-- move, a tech sees moves of their bookings, the desk sees moves others made (client link = "client"). Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fd01', '14085557001', 'authenticated', 'authenticated'),   -- owner at the desk
  ('00000000-0000-0000-0000-00000000fd02', '14085557002', 'authenticated', 'authenticated');   -- Kim, tech
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon;
insert into public.platform_admins (auth_user_id) select id from auth.users on conflict do nothing;  -- salons are invite-only
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000090a1', 'ownerName', 'Mai', 'salonName', 'Pay Nails', 'state', 'CA', 'step', 9,
  'staff', jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-00000000908a', 'name', 'Kim', 'phone', '+14085557002', 'role', 'tech'))));
reset role;
insert into public.services (id, salon_id, category, name, minutes, price_cents, price_from) values
  ('00000000-0000-0000-0000-0000000092b1', '00000000-0000-0000-0000-0000000090a1', 'Pedicure', 'Spa pedicure', 60, 8500, false);
insert into public.tickets (id, salon_id, number, client_name, opened_by, created_at)
  values ('00000000-0000-0000-0000-0000000090c1', '00000000-0000-0000-0000-0000000090a1', 1, 'Trang', null, now());
insert into public.ticket_lines (id, ticket_id, salon_id, kind, service_id, staff_id, name, minutes, amount_cents, sort)
  values ('00000000-0000-0000-0000-0000000091a1', '00000000-0000-0000-0000-0000000090c1', '00000000-0000-0000-0000-0000000090a1', 'service',
          '00000000-0000-0000-0000-0000000092b1', '00000000-0000-0000-0000-00000000908a', 'Spa pedicure', 60, 8500, 0);
insert into public.appointments (id, salon_id, staff_id, start_at, end_at, status, source, client_name, services, ticket_id)
  values ('00000000-0000-0000-0000-0000000093a1', '00000000-0000-0000-0000-0000000090a1', '00000000-0000-0000-0000-00000000908a',
          now() - interval '30 minutes', now() + interval '30 minutes', 'arrived', 'phone', 'Trang', '[]'::jsonb, '00000000-0000-0000-0000-0000000090c1');

-- Two online bookings: Rosa with Kim, Lan with anyone.
insert into public.appointments (id, salon_id, staff_id, start_at, end_at, status, source, client_name, services)
  values ('00000000-0000-0000-0000-0000000093a2', '00000000-0000-0000-0000-0000000090a1', '00000000-0000-0000-0000-00000000908a',
          now() + interval '1 day', now() + interval '1 day 1 hour', 'booked', 'web', 'Rosa', '[]'::jsonb),
         ('00000000-0000-0000-0000-0000000093a3', '00000000-0000-0000-0000-0000000090a1', null,
          now() + interval '2 day', now() + interval '2 day 1 hour', 'booked', 'web', 'Lan', '[]'::jsonb);
update public.appointments set arrived_at = now() - interval '20 minutes' where id = '00000000-0000-0000-0000-0000000093a1';

-- Kim joins.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd02","role":"authenticated"}', true);
select public.claim_memberships();
reset role;

-- The owner moves Rosa one hour later (owner's own move: not in the owner's list, in Kim's).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd01","role":"authenticated"}', true);
update public.appointments set start_at = start_at + interval '1 hour', end_at = end_at + interval '1 hour'
 where id = '00000000-0000-0000-0000-0000000093a2';
-- Lan changes her own booking by the change link (no login) and lands on Kim.
select set_config('request.jwt.claims', '{}', true);
update public.appointments set start_at = start_at + interval '2 hour', end_at = end_at + interval '2 hour',
       staff_id = '00000000-0000-0000-0000-00000000908a'
 where id = '00000000-0000-0000-0000-0000000093a3';
-- Only the end changes (a tech stretched it): no move.
update public.appointments set end_at = end_at + interval '15 minutes' where id = '00000000-0000-0000-0000-0000000093a1';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd02","role":"authenticated"}', true);
insert into t_out values ('tech', public.my_activity('00000000-0000-0000-0000-0000000090a1'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd01","role":"authenticated"}', true);
insert into t_out values ('owner', public.my_activity('00000000-0000-0000-0000-0000000090a1'));
reset role;

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out);
  om text[] := (select array_agg(e->>'client' order by e->>'client') from jsonb_array_elements(o->'owner'->'items') e where e->>'type' = 'moved');
  tm text[] := (select array_agg(e->>'client' order by e->>'client') from jsonb_array_elements(o->'tech'->'items') e where e->>'type' = 'moved');
  lan jsonb := (select e from jsonb_array_elements(o->'owner'->'items') e where e->>'type' = 'moved' and e->>'client' = 'Lan');
begin
  if (select count(*) from public.appt_moves where salon_id = '00000000-0000-0000-0000-0000000090a1') <> 2 then raise exception 'FAIL move rows'; end if;
  -- Owner: only Lan's move (Rosa's was the owner's own).
  if om is distinct from array['Lan'] then raise exception 'FAIL owner moved: %', om; end if;
  if lan->>'by' <> 'client' or lan->>'tech' <> 'Kim' or (lan->>'from')::timestamptz >= (lan->>'start')::timestamptz then raise exception 'FAIL Lan row: %', lan; end if;
  -- Kim: both (the owner moved Rosa, Lan moved onto Kim).
  if tm is distinct from array['Lan','Rosa'] then raise exception 'FAIL tech moved: %', tm; end if;
  raise notice 'activity_moved: PASS';
end $$;
rollback;
