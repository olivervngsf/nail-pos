-- Activity feed (Dec 15): one list per person, from tickets / appointments / notify_queue. Owner sees the salon, a tech
-- only their own; read state per login; a stranger is refused. Rolls back.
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

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd02","role":"authenticated"}', true);
select public.claim_memberships();
select public.tech_ready('00000000-0000-0000-0000-0000000090c1');
insert into t_out values ('tech', public.my_activity('00000000-0000-0000-0000-0000000090a1'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd01","role":"authenticated"}', true);
insert into t_out values ('owner', public.my_activity('00000000-0000-0000-0000-0000000090a1'));
select public.my_activity_read('00000000-0000-0000-0000-0000000090a1');
insert into t_out values ('owner2', public.my_activity('00000000-0000-0000-0000-0000000090a1'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd09","role":"authenticated"}', true);
do $$ begin
  begin perform public.my_activity('00000000-0000-0000-0000-0000000090a1'); insert into t_out values ('stranger', '"ok"');
  exception when others then insert into t_out values ('stranger', to_jsonb(sqlerrm)); end;
end $$;
reset role;

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out);
  ot text[] := (select array_agg(e->>'type' order by e->>'type') from jsonb_array_elements(o->'owner'->'items') e);
  tt text[] := (select array_agg(e->>'type' order by e->>'type') from jsonb_array_elements(o->'tech'->'items') e);
begin
  -- Owner: Kim finished, Trang checked in, two online bookings.
  if ot is distinct from array['booking','booking','checkin','ready'] then raise exception 'FAIL owner types: %', ot; end if;
  -- Kim: own finish, own check-in, her two bookings someone else made (Trang by the desk, Rosa online); never Lan's.
  if tt is distinct from array['booking','booking','checkin','ready'] then raise exception 'FAIL tech types: %', tt; end if;
  if exists (select 1 from jsonb_array_elements(o->'tech'->'items') e where e->>'client' = 'Lan') then raise exception 'FAIL tech sees another booking'; end if;
  if (select e->>'by' from jsonb_array_elements(o->'owner'->'items') e where e->>'type' = 'ready') <> 'Kim' then raise exception 'FAIL ready by: %', o->'owner'; end if;
  if o->'owner'->>'readAt' is not null or o->'owner2'->>'readAt' is null then raise exception 'FAIL read state: % / %', o->'owner'->'readAt', o->'owner2'->'readAt'; end if;
  if o->>'stranger' = 'ok' then raise exception 'FAIL a stranger read the feed'; end if;
  raise notice 'PASS activity_feed';
end $$;
rollback;
