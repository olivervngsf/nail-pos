-- Tech Start: Kim taps Start on her own booking → an open ticket with the booked services, the booking is in the chair,
-- logged ticket.tech_started. Lan can't start Kim's booking. Start again = same ticket. Kim adds a service, Finish ticket
-- locks it. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fd01', '14085555001', 'authenticated', 'authenticated'),   -- owner
  ('00000000-0000-0000-0000-00000000fd02', '14085555002', 'authenticated', 'authenticated'),   -- Kim, tech
  ('00000000-0000-0000-0000-00000000fd03', '14085555003', 'authenticated', 'authenticated');   -- Lan, tech
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon;
insert into public.platform_admins (auth_user_id) select id from auth.users on conflict do nothing;  -- salons are invite-only
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000090a1', 'ownerName', 'Mai', 'salonName', 'Start Nails', 'state', 'CA', 'step', 9,
  'staff', jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000908a', 'name', 'Kim', 'phone', '+14085555002', 'role', 'tech'),
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000908b', 'name', 'Lan', 'phone', '+14085555003', 'role', 'tech'))));
reset role;
insert into public.services (id, salon_id, category, name, minutes, price_cents, price_from) values
  ('00000000-0000-0000-0000-0000000092b1', '00000000-0000-0000-0000-0000000090a1', 'Pedicure', 'Spa pedicure', 60, 5800, false),
  ('00000000-0000-0000-0000-0000000092b2', '00000000-0000-0000-0000-0000000090a1', 'Wax', 'Eyebrows', 15, 1200, false);
insert into public.appointments (id, salon_id, client_name, staff_id, start_at, end_at, services, status) values
  ('00000000-0000-0000-0000-0000000093a1', '00000000-0000-0000-0000-0000000090a1', 'Mia', '00000000-0000-0000-0000-00000000908a',
   now() + interval '10 minutes', now() + interval '85 minutes',
   '[{"name":"Spa pedicure","cents":5800,"minutes":60,"serviceId":"00000000-0000-0000-0000-0000000092b1"},{"name":"Eyebrows","cents":1200,"minutes":15,"serviceId":"00000000-0000-0000-0000-0000000092b2"}]', 'confirmed');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd03","role":"authenticated"}', true);
select public.claim_memberships();
do $$ begin
  begin perform public.tech_start('00000000-0000-0000-0000-0000000093a1', '00000000-0000-0000-0000-0000000094c0');
    insert into t_out values ('lan_start', '"ok"'); exception when others then insert into t_out values ('lan_start', to_jsonb(sqlerrm)); end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd02","role":"authenticated"}', true);
select public.claim_memberships();
insert into t_out values ('start', public.tech_start('00000000-0000-0000-0000-0000000093a1', '00000000-0000-0000-0000-0000000094c1'));
insert into t_out values ('again', public.tech_start('00000000-0000-0000-0000-0000000093a1', '00000000-0000-0000-0000-0000000094c2'));
select public.tech_add_service('00000000-0000-0000-0000-0000000094c1', '00000000-0000-0000-0000-0000000095a1', '00000000-0000-0000-0000-0000000092b2');
select public.tech_ready('00000000-0000-0000-0000-0000000094c1');
do $$ begin
  begin perform public.tech_add_service('00000000-0000-0000-0000-0000000094c1', gen_random_uuid(), '00000000-0000-0000-0000-0000000092b2');
    insert into t_out values ('add_after', '"ok"'); exception when others then insert into t_out values ('add_after', to_jsonb(sqlerrm)); end;
end $$;
reset role;
insert into t_out values
  ('ticket', (select to_jsonb(t) - 'receipt_code' from public.tickets t where id = '00000000-0000-0000-0000-0000000094c1')),
  ('lines', (select jsonb_agg(name order by sort) from public.ticket_lines where ticket_id = '00000000-0000-0000-0000-0000000094c1' and removed_at is null)),
  ('appt', (select jsonb_build_object('status', status, 'ticket', ticket_id, 'arrived', arrived_at is not null) from public.appointments where id = '00000000-0000-0000-0000-0000000093a1')),
  ('log', (select jsonb_agg(action order by action) from public.audit_log where salon_id = '00000000-0000-0000-0000-0000000090a1'
     and action in ('ticket.tech_started', 'ticket.tech_added', 'ticket.tech_ready')));

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out);
begin
  if o->>'lan_start' <> 'not allowed' then raise exception 'FAIL another tech started it: %', o->'lan_start'; end if;
  if (o->'start'->>'ok')::boolean is not true or o->'start'->>'ticket' <> '00000000-0000-0000-0000-0000000094c1' then raise exception 'FAIL start: %', o->'start'; end if;
  if o->'again'->>'ticket' <> '00000000-0000-0000-0000-0000000094c1' then raise exception 'FAIL start again made a new ticket: %', o->'again'; end if;
  if o->'lines' <> '["Spa pedicure", "Eyebrows", "Eyebrows"]'::jsonb then raise exception 'FAIL lines: %', o->'lines'; end if;
  if (o->'ticket'->>'subtotal_cents')::int <> 8200 or o->'ticket'->>'started_by' <> '00000000-0000-0000-0000-00000000908a' or o->'ticket'->>'status' <> 'open' then
    raise exception 'FAIL ticket: %', o->'ticket'; end if;
  if o->'appt'->>'status' <> 'arrived' or o->'appt'->>'ticket' <> '00000000-0000-0000-0000-0000000094c1' then raise exception 'FAIL appt: %', o->'appt'; end if;
  if o->>'add_after' <> 'sent to the front desk' then raise exception 'FAIL add after finish: %', o->'add_after'; end if;
  if o->'log' <> '["ticket.tech_added", "ticket.tech_ready", "ticket.tech_started"]'::jsonb then raise exception 'FAIL log: %', o->'log'; end if;
  raise notice 'PASS tech_start';
end $$;
rollback;
