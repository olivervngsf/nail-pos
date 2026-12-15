-- Ready to pay (Dec 14): after the tech taps Finish, the desk sees it on the calendar (appt_list readyAt/readyBy) and in
-- ready_tickets (desk only; a tech is refused). Rolls back.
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

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd01","role":"authenticated"}', true);
insert into t_out values ('before', (select count(*)::text::jsonb from public.ready_tickets('00000000-0000-0000-0000-0000000090a1')));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd02","role":"authenticated"}', true);
select public.claim_memberships();
select public.tech_ready('00000000-0000-0000-0000-0000000090c1');
do $$ begin
  begin perform public.ready_tickets('00000000-0000-0000-0000-0000000090a1'); insert into t_out values ('tech_list', '"ok"');
  exception when others then insert into t_out values ('tech_list', to_jsonb(sqlerrm)); end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd01","role":"authenticated"}', true);
insert into t_out values ('after', (select jsonb_agg(to_jsonb(r)) from public.ready_tickets('00000000-0000-0000-0000-0000000090a1') r));
insert into t_out values ('appt', (select e from jsonb_array_elements(public.appt_list('00000000-0000-0000-0000-0000000090a1', now() - interval '1 day', now() + interval '1 day')) e limit 1));
reset role;

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out);
begin
  if (o->>'before')::int <> 0 then raise exception 'FAIL ready before Finish: %', o->'before'; end if;
  if o->>'tech_list' <> 'desk only' then raise exception 'FAIL a tech read ready_tickets: %', o->'tech_list'; end if;
  if o->'after'->0->>'ready_by' <> 'Kim' or (o->'after'->0->>'cents')::int <> 8500 or o->'after'->0->>'client_name' <> 'Trang'
     or o->'after'->0->>'appt_id' <> '00000000-0000-0000-0000-0000000093a1' then raise exception 'FAIL ready_tickets: %', o->'after'; end if;
  if o->'appt'->>'readyAt' is null or o->'appt'->>'readyBy' <> 'Kim' then raise exception 'FAIL appt_list ready: %', o->'appt'; end if;
  raise notice 'PASS ready_to_pay';
end $$;
rollback;
