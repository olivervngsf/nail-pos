-- Tech phone 6: staff_book takes custom services (this booking only) + a note. Bad custom name refused. Rolls back.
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
insert into t_out values ('mix', public.staff_book(jsonb_build_object('id', '00000000-0000-0000-0000-0000000087b1', 'salonId', '00000000-0000-0000-0000-0000000081a1',
  'phone', '+14085550199', 'name', 'Nina Ho', 'note', '  Bring her own polish  ',
  'serviceIds', jsonb_build_array('00000000-0000-0000-0000-0000000086b1'),
  'custom', jsonb_build_array(jsonb_build_object('name', 'Chrome tips', 'minutes', 20, 'cents', 1800)),
  'day', current_date + 5, 'start', 600)));
insert into t_out values ('only', public.staff_book(jsonb_build_object('id', '00000000-0000-0000-0000-0000000087b2', 'salonId', '00000000-0000-0000-0000-0000000081a1',
  'phone', '+14085550198', 'name', 'Ola',
  'custom', jsonb_build_array(jsonb_build_object('name', 'Gem fix', 'minutes', 15, 'cents', 500)),
  'day', current_date + 5, 'start', 720)));
insert into t_out values ('badname', public.staff_book(jsonb_build_object('id', gen_random_uuid(), 'salonId', '00000000-0000-0000-0000-0000000081a1',
  'phone', '+14085550197', 'name', 'P',
  'custom', jsonb_build_array(jsonb_build_object('name', '1', 'minutes', 15, 'cents', 300)),
  'day', current_date + 5, 'start', 840)));
insert into t_out values ('badprice', public.staff_book(jsonb_build_object('id', gen_random_uuid(), 'salonId', '00000000-0000-0000-0000-0000000081a1',
  'phone', '+14085550197', 'name', 'P',
  'custom', jsonb_build_array(jsonb_build_object('name', 'Huge', 'minutes', 15, 'cents', 200000)),
  'day', current_date + 5, 'start', 840)));
reset role;
do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out); a public.appointments;
begin
  if (o->'mix'->>'ok')::boolean is not true then raise exception 'FAIL mix: %', o->'mix'; end if;
  select * into a from public.appointments where id = '00000000-0000-0000-0000-0000000087b1';
  if a.note <> 'Bring her own polish' then raise exception 'FAIL note: %', a.note; end if;
  if jsonb_array_length(a.services) <> 2 or not (a.services @> '[{"name":"Chrome tips","custom":true,"cents":1800}]') then raise exception 'FAIL services: %', a.services; end if;
  if extract(epoch from a.end_at - a.start_at) / 60 <> 65 then raise exception 'FAIL minutes: %', a.end_at - a.start_at; end if;
  if (o->'only'->>'ok')::boolean is not true then raise exception 'FAIL custom only: %', o->'only'; end if;
  if o->'badname'->>'reason' <> 'custom' or o->'badprice'->>'reason' <> 'custom' then raise exception 'FAIL bad custom: % %', o->'badname', o->'badprice'; end if;
  raise notice 'PASS tech_book_custom';
end $$;
rollback;
