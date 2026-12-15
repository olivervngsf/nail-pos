-- Tech phone 4/5 · My clients + Rebook: Kim sees only clients she did (paid ticket line) or booked, phones as ••last 4,
-- visits + usual gap + next booking; search by name / last 4; my_regulars has no full phone; staff_book by clientId only
-- for her own clients (Lan's client = refused), logged booking.tech_rebook. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fd01', '14085557001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fd02', '14085557002', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fd03', '14085557003', 'authenticated', 'authenticated');
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon;
insert into public.platform_admins (auth_user_id) select id from auth.users where id::text like '%fd0_' on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000081a1', 'ownerName', 'Mai', 'salonName', 'Client Nails', 'state', 'CA', 'step', 9,
  'hours', (select jsonb_agg(jsonb_build_object('on', true, 'open', '09:00', 'close', '19:00')) from generate_series(1, 7)),
  'staff', jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000818a', 'name', 'Kim', 'phone', '+14085557002', 'role', 'tech'),
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000818b', 'name', 'Lan', 'phone', '+14085557003', 'role', 'tech'))));
reset role;
insert into public.services (id, salon_id, category, name, minutes, price_cents, price_from) values
  ('00000000-0000-0000-0000-0000000086b1', '00000000-0000-0000-0000-0000000081a1', 'Hands', 'Gel manicure', 45, 4500, false),
  ('00000000-0000-0000-0000-0000000086b2', '00000000-0000-0000-0000-0000000081a1', 'Art', 'Nail art', 15, 1500, false);
insert into public.clients (id, salon_id, phone, name) values
  ('00000000-0000-0000-0000-0000000082c1', '00000000-0000-0000-0000-0000000081a1', '+14085550101', 'Ana Vo'),
  ('00000000-0000-0000-0000-0000000082c2', '00000000-0000-0000-0000-0000000081a1', '+14085550102', 'Bea Ho'),
  ('00000000-0000-0000-0000-0000000082c3', '00000000-0000-0000-0000-0000000081a1', '+14085550103', 'Cara Ly');
insert into public.tickets (id, salon_id, number, client_id, status, paid_at, created_at) values
  ('00000000-0000-0000-0000-0000000083d1', '00000000-0000-0000-0000-0000000081a1', 1, '00000000-0000-0000-0000-0000000082c1', 'paid', now() - interval '30 days', now() - interval '30 days'),
  ('00000000-0000-0000-0000-0000000083d2', '00000000-0000-0000-0000-0000000081a1', 2, '00000000-0000-0000-0000-0000000082c1', 'paid', now() - interval '9 days', now() - interval '9 days'),
  ('00000000-0000-0000-0000-0000000083d3', '00000000-0000-0000-0000-0000000081a1', 3, '00000000-0000-0000-0000-0000000082c2', 'paid', now() - interval '5 days', now() - interval '5 days');
insert into public.ticket_lines (id, salon_id, ticket_id, kind, service_id, staff_id, name, minutes, amount_cents, sort) values
  (gen_random_uuid(), '00000000-0000-0000-0000-0000000081a1', '00000000-0000-0000-0000-0000000083d1', 'service', '00000000-0000-0000-0000-0000000086b1', '00000000-0000-0000-0000-00000000818a', 'Gel manicure', 45, 4500, 0),
  (gen_random_uuid(), '00000000-0000-0000-0000-0000000081a1', '00000000-0000-0000-0000-0000000083d2', 'service', '00000000-0000-0000-0000-0000000086b1', '00000000-0000-0000-0000-00000000818a', 'Gel manicure', 45, 4500, 0),
  (gen_random_uuid(), '00000000-0000-0000-0000-0000000081a1', '00000000-0000-0000-0000-0000000083d2', 'service', '00000000-0000-0000-0000-0000000086b2', '00000000-0000-0000-0000-00000000818a', 'Nail art', 15, 1500, 1),
  (gen_random_uuid(), '00000000-0000-0000-0000-0000000081a1', '00000000-0000-0000-0000-0000000083d3', 'service', '00000000-0000-0000-0000-0000000086b1', '00000000-0000-0000-0000-00000000818b', 'Gel manicure', 45, 4500, 0);
insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status) values
  ('00000000-0000-0000-0000-0000000087a1', '00000000-0000-0000-0000-0000000081a1', '00000000-0000-0000-0000-0000000082c3', 'Cara Ly', '00000000-0000-0000-0000-00000000818a',
   now() + interval '3 days', now() + interval '3 days 45 minutes', '[]', 'confirmed');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd02","role":"authenticated"}', true);
select public.claim_memberships();
insert into t_out values ('all', public.my_clients('00000000-0000-0000-0000-0000000081a1', ''));
insert into t_out values ('q4', public.my_clients('00000000-0000-0000-0000-0000000081a1', '0101'));
insert into t_out values ('qname', public.my_clients('00000000-0000-0000-0000-0000000081a1', 'cara'));
insert into t_out values ('qbea', public.my_clients('00000000-0000-0000-0000-0000000081a1', 'bea'));
insert into t_out values ('reg', public.my_regulars('00000000-0000-0000-0000-0000000081a1'));
insert into t_out values ('bea_book', public.staff_book(jsonb_build_object('id', gen_random_uuid(), 'salonId', '00000000-0000-0000-0000-0000000081a1',
  'clientId', '00000000-0000-0000-0000-0000000082c2', 'name', 'x', 'serviceIds', jsonb_build_array('00000000-0000-0000-0000-0000000086b1'),
  'day', current_date + 4, 'start', 600)));
insert into t_out values ('ana_book', public.staff_book(jsonb_build_object('id', '00000000-0000-0000-0000-0000000087a9', 'salonId', '00000000-0000-0000-0000-0000000081a1',
  'clientId', '00000000-0000-0000-0000-0000000082c1', 'name', '', 'rebook', true,
  'serviceIds', jsonb_build_array('00000000-0000-0000-0000-0000000086b1', '00000000-0000-0000-0000-0000000086b2'),
  'day', current_date + 4, 'start', 600)));
reset role;
insert into t_out values
  ('appt', (select jsonb_build_object('client', client_id, 'name', client_name, 'mins', extract(epoch from end_at - start_at) / 60) from public.appointments where id = '00000000-0000-0000-0000-0000000087a9')),
  ('log', (select jsonb_agg(action) from public.audit_log where salon_id = '00000000-0000-0000-0000-0000000081a1' and action like 'booking.tech_%'));
-- Lan sees Bea only
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd03","role":"authenticated"}', true);
select public.claim_memberships();
insert into t_out values ('lan', public.my_clients('00000000-0000-0000-0000-0000000081a1', ''));
reset role;

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out); ana jsonb;
begin
  if (select jsonb_agg(x->>'name' order by x->>'name') from jsonb_array_elements(o->'all') x) <> '["Ana Vo","Cara Ly"]'::jsonb then raise exception 'FAIL Kim''s list: %', o->'all'; end if;
  select x into ana from jsonb_array_elements(o->'all') x where x->>'name' = 'Ana Vo';
  if ana->>'phone' <> '••0101' then raise exception 'FAIL phone not masked: %', ana; end if;
  if (ana->>'visits')::int <> 2 or (ana->>'gapDays')::int <> 21 then raise exception 'FAIL visits/gap: %', ana; end if;
  if jsonb_array_length(ana->'last') <> 2 then raise exception 'FAIL last services: %', ana->'last'; end if;
  if (select x->>'nextAt' from jsonb_array_elements(o->'all') x where x->>'name' = 'Cara Ly') is null then raise exception 'FAIL Cara next booking'; end if;
  if jsonb_array_length(o->'q4') <> 1 or o->'q4'->0->>'name' <> 'Ana Vo' then raise exception 'FAIL last-4 search: %', o->'q4'; end if;
  if jsonb_array_length(o->'qname') <> 1 then raise exception 'FAIL name search: %', o->'qname'; end if;
  if jsonb_array_length(o->'qbea') <> 0 then raise exception 'FAIL Kim found Lan''s client: %', o->'qbea'; end if;
  if (select bool_or(x->>'phone' like '+%') from jsonb_array_elements(o->'reg') x) then raise exception 'FAIL regulars full phone: %', o->'reg'; end if;
  if o->'bea_book'->>'reason' is distinct from 'client' then raise exception 'FAIL booked Lan''s client: %', o->'bea_book'; end if;
  if (o->'ana_book'->>'ok')::boolean is not true then raise exception 'FAIL rebook Ana: %', o->'ana_book'; end if;
  if o->'appt'->>'client' <> '00000000-0000-0000-0000-0000000082c1' or o->'appt'->>'name' <> 'Ana Vo' or round((o->'appt'->>'mins')::numeric) <> 60 then raise exception 'FAIL rebook row: %', o->'appt'; end if;
  if o->'log' <> '["booking.tech_rebook"]'::jsonb then raise exception 'FAIL log: %', o->'log'; end if;
  if (select jsonb_agg(x->>'name') from jsonb_array_elements(o->'lan') x) <> '["Bea Ho"]'::jsonb then raise exception 'FAIL Lan''s list: %', o->'lan'; end if;
  raise notice 'PASS my_clients';
end $$;
rollback;
