-- Activity visits (Dec 17): a check-in someone already started (ticket opened) or that moved on is "handled" and
-- no longer in Needs me; a waiting one still is. Finished + paid rows carry the booking id so the app folds one visit
-- into one row. Rolls back.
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

-- Mai checked in yesterday, nobody started her (still 'arrived', no ticket): handled = false (the app hides Start: past day).
insert into public.appointments (id, salon_id, staff_id, start_at, end_at, status, source, client_name, services, arrived_at)
  values ('00000000-0000-0000-0000-0000000093a4', '00000000-0000-0000-0000-0000000090a1', '00000000-0000-0000-0000-00000000908a',
          now() - interval '1 day', now() - interval '23 hours', 'arrived', 'phone', 'Mai', '[]'::jsonb, now() - interval '1 day');
-- Hoa checked in, then no-show'd: handled.
insert into public.appointments (id, salon_id, staff_id, start_at, end_at, status, source, client_name, services, arrived_at)
  values ('00000000-0000-0000-0000-0000000093a5', '00000000-0000-0000-0000-0000000090a1', '00000000-0000-0000-0000-00000000908a',
          now() - interval '2 hours', now() - interval '1 hour', 'no_show', 'phone', 'Hoa', '[]'::jsonb, now() - interval '2 hours');
update public.appointments set arrived_at = now() - interval '20 minutes' where id = '00000000-0000-0000-0000-0000000093a1';
-- Trang's ticket (opened at check-in) is finished, then paid.
update public.tickets set ready_at = now() - interval '5 minutes', status = 'paid', paid_at = now() - interval '1 minute', total_cents = 8500
 where id = '00000000-0000-0000-0000-0000000090c1';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd02","role":"authenticated"}', true);
select public.claim_memberships();
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd01","role":"authenticated"}', true);
insert into t_out select 'owner', public.my_activity('00000000-0000-0000-0000-0000000090a1');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fd02","role":"authenticated"}', true);
insert into t_out select 'tech', public.my_activity('00000000-0000-0000-0000-0000000090a1');
reset role;

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out);
  ci jsonb; side text;
begin
  foreach side in array array['owner', 'tech'] loop
    ci := (select jsonb_object_agg(e->>'client', e) from jsonb_array_elements(o->side->'items') e where e->>'type' = 'checkin');
    if (ci->'Trang'->>'handled')::boolean is not true or ci->'Trang'->>'group' <> 'bookings' or ci->'Trang'->>'ticketId' is null then raise exception 'FAIL % Trang: %', side, ci->'Trang'; end if;
    if (ci->'Hoa'->>'handled')::boolean is not true or ci->'Hoa'->>'status' <> 'no_show' then raise exception 'FAIL % Hoa: %', side, ci->'Hoa'; end if;
    if (ci->'Mai'->>'handled')::boolean is not false or ci->'Mai'->>'group' <> 'needs' then raise exception 'FAIL % Mai: %', side, ci->'Mai'; end if;
    if not exists (select 1 from jsonb_array_elements(o->side->'items') e where e->>'type' in ('ready', 'paid')
                    and e->>'apptId' = '00000000-0000-0000-0000-0000000093a1') then raise exception 'FAIL % no apptId on finished/paid', side; end if;
  end loop;
  raise notice 'activity_visits: PASS';
end $$;
rollback;
