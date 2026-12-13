-- Every tech step is logged (Oliver, Dec 13): a tech booking a new client from their phone was the one step with no
-- audit row (change + cancel already log booking.tech_change / booking.tech_cancel). Now staff_book logs booking.tech_book.
create or replace function public.staff_book(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare sid uuid := (p->>'salonId')::uuid; me uuid := public._me_in(sid); s public.salons; cid uuid; mins int; svc jsonb;
  day date := (p->>'day')::date; st int := (p->>'start')::int; starts timestamptz;
begin
  if me is null then raise exception 'not allowed'; end if;
  if exists (select 1 from public.appointments where id = (p->>'id')::uuid) then return jsonb_build_object('ok', true, 'repeat', true); end if;
  if not public._tech_may(sid, 'tech.book') then return jsonb_build_object('ok', false, 'reason', 'off'); end if;
  select * into s from public.salons where id = sid;
  perform pg_advisory_xact_lock(hashtext('book:' || sid::text));
  select coalesce(sum(minutes), 0)::int, coalesce(jsonb_agg(jsonb_build_object('serviceId', id, 'name', name, 'minutes', minutes, 'cents', price_cents)), '[]')
    into mins, svc from public.services where salon_id = sid and archived_at is null
      and id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p->'serviceIds', '[]')) x);
  if mins = 0 then return jsonb_build_object('ok', false, 'reason', 'bad'); end if;
  if not exists (select 1 from public._free_starts(sid, day, me, mins, false) f where f.start_min = st) then
    return jsonb_build_object('ok', false, 'reason', 'taken');
  end if;
  if coalesce(p->>'phone', '') ~ '^\+1[0-9]{10}$' then
    insert into public.clients (salon_id, phone, name) values (sid, p->>'phone', coalesce(trim(p->>'name'), ''))
    on conflict (salon_id, phone) do update set name = coalesce(nullif(public.clients.name, ''), excluded.name) returning id into cid;
  end if;
  starts := (day + make_interval(mins => st))::timestamp at time zone s.time_zone;
  insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status, source, created_by)
  values ((p->>'id')::uuid, sid, cid, coalesce(trim(p->>'name'), ''), me, starts,
          (day + make_interval(mins => st + mins))::timestamp at time zone s.time_zone, svc, 'booked', 'staff_phone', me);
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (sid, public.my_person_id(), 'booking.tech_book',
          jsonb_build_object('id', (p->>'id')::uuid, 'client', coalesce(trim(p->>'name'), ''), 'when', starts,
                             'services', (select jsonb_agg(x->>'name') from jsonb_array_elements(svc) x)));
  return jsonb_build_object('ok', true);
end $function$;
