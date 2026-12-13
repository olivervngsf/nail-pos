-- Tech Start (Dec 13, Oliver): the tech taps Start on their own booking when the client sits down. That opens the
-- ticket with the booked services (so the front desk sees it started, by whom and when), marks the booking as in the
-- chair, and sends the tech to the ticket page to add services. Finish ticket (= tech_ready) then locks it for techs.
-- Logged as ticket.tech_started.

alter table public.tickets add column if not exists started_by uuid references public.memberships(id);

create or replace function public.tech_start(p_appt uuid, p_ticket uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.appointments; me uuid; ts text; num int; s jsonb; i int := 0; sub bigint := 0; mins int := 0; tid uuid;
begin
  select * into a from public.appointments where id = p_appt for update;
  if a.id is null then raise exception 'not allowed'; end if;
  me := public._me_in(a.salon_id);
  if me is null or a.staff_id is distinct from me then raise exception 'not allowed'; end if;
  -- Already started (by the desk or on this phone): hand back the open ticket.
  if a.ticket_id is not null then
    select t.status into ts from public.tickets t where t.id = a.ticket_id;
    if ts is not null and ts <> 'open' then return jsonb_build_object('ok', false, 'reason', 'paid'); end if;
    return jsonb_build_object('ok', true, 'ticket', a.ticket_id, 'already', true);
  end if;
  if a.status not in ('booked', 'confirmed', 'arrived') then return jsonb_build_object('ok', false, 'reason', 'started'); end if;
  if p_ticket is null then raise exception 'ticket id required'; end if;

  insert into public.ticket_counters (salon_id) values (a.salon_id) on conflict (salon_id) do update set last = public.ticket_counters.last + 1;
  select last into num from public.ticket_counters where salon_id = a.salon_id;
  insert into public.tickets (id, salon_id, number, client_id, client_name, opened_by, started_by, created_at)
  values (p_ticket, a.salon_id, num, a.client_id, coalesce(a.client_name, ''), me, me, now())
  returning id into tid;
  for s in select * from jsonb_array_elements(coalesce(a.services, '[]'::jsonb)) loop
    i := i + 1;
    insert into public.ticket_lines (id, salon_id, ticket_id, kind, service_id, staff_id, name, minutes, amount_cents, price_from, sort)
    values (gen_random_uuid(), a.salon_id, tid, 'service',
            (select sv.id from public.services sv where sv.id = nullif(s->>'serviceId', '')::uuid and sv.salon_id = a.salon_id),
            me, coalesce(s->>'name', ''), coalesce((s->>'minutes')::int, 0), greatest(coalesce((s->>'cents')::bigint, 0), 0),
            coalesce((s->>'priceFrom')::boolean, false), i);
    sub := sub + greatest(coalesce((s->>'cents')::bigint, 0), 0);
    mins := mins + coalesce((s->>'minutes')::int, 0);
  end loop;
  update public.tickets set subtotal_cents = sub, total_cents = sub where id = tid;
  -- Same as the desk seating a client: in the chair from now, for the booked length.
  update public.appointments set status = 'arrived', arrived_at = coalesce(arrived_at, now()), ticket_id = tid,
    start_at = now(), end_at = now() + make_interval(mins => greatest(case when mins > 0 then mins else extract(epoch from (a.end_at - a.start_at))::int / 60 end, 15)),
    updated_at = now()
  where id = a.id;
  update public.reminders set status = 'skipped', error = 'client is here' where appointment_id = a.id and status = 'queued';
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (a.salon_id, public.my_person_id(), 'ticket.tech_started',
          jsonb_build_object('ticket', tid, 'number', num, 'appt', a.id, 'client', a.client_name, 'cents', sub));
  return jsonb_build_object('ok', true, 'ticket', tid, 'number', num);
end $$;

revoke all on function public.tech_start(uuid, uuid) from public, anon;
grant execute on function public.tech_start(uuid, uuid) to authenticated;
