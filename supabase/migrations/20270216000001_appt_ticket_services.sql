-- Booking = ticket once a ticket is open (Dec 14, Oliver: Trang Garcia's booking showed 1 service $85, her paid ticket #5359
-- had 3 services $208: the tech tapped Start, then added 2 services on their phone; ticket_lines got them, the booking's own
-- `services` copy never changed, and appt_list / my_appts sent that old copy to the calendar, the booking drawer and the tech app).
-- One rule: when a booking has a ticket with service lines, its services ARE the ticket's (not removed, in ticket order).
-- No booking row is rewritten; the read just looks at the ticket.
create or replace function public._appt_services(p_services jsonb, p_ticket uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('serviceId', l.service_id, 'name', l.name,
        'minutes', coalesce(l.minutes, 0), 'cents', l.amount_cents)) order by l.sort)
       from public.ticket_lines l
      where p_ticket is not null and l.ticket_id = p_ticket and l.kind = 'service' and l.removed_at is null),
    coalesce(p_services, '[]'::jsonb));
$$;
revoke all on function public._appt_services(jsonb, uuid) from public, anon, authenticated;

create or replace function public.appt_list(p_salon uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (
    select public._is_desk(p_salon) as desk,
      (select m.id from public.memberships m where m.salon_id = p_salon and m.person_id = public.my_person_id() and m.archived_at is null) as mid
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'start', a.start_at, 'end', a.end_at, 'staffId', a.staff_id, 'status', a.status, 'source', a.source, 'note', a.note,
    'services', public._appt_services(a.services, a.ticket_id), 'ticketId', a.ticket_id, 'repeatRuleId', a.repeat_rule_id, 'updatedAt', a.updated_at,
    'arrivedAt', a.arrived_at, 'seatReason', a.seat_reason,
    'client', case when a.client_id is null then jsonb_build_object('name', a.client_name, 'phone', '')
              else jsonb_build_object('id', c.id, 'name', coalesce(nullif(c.name, ''), a.client_name),
                'phone', case when me.desk then c.phone else '' end, 'care', c.care <> '', 'textsOk', c.texts_ok) end,
    'ticketStatus', tk.status,
    'readyAt', case when tk.status = 'open' then tk.ready_at end,
    'readyBy', case when tk.status = 'open' and tk.ready_at is not null then (select r.display_name from public.memberships r where r.id = tk.ready_by) end,
    'messagedAt', (select max(r.sent_at) from public.reminders r where r.appointment_id = a.id and r.status = 'sent')
  ) order by a.start_at), '[]'::jsonb)
  from me, public.appointments a
    left join public.clients c on c.id = a.client_id
    left join public.tickets tk on tk.id = a.ticket_id
  where a.salon_id = p_salon and public.is_member(p_salon) and a.start_at < p_to and a.end_at > p_from
    and (me.desk or a.staff_id = me.mid);
$$;

create or replace function public.my_appts(p_salon uuid, p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare mid uuid;
begin
  select m.id into mid from public.memberships m
  where m.salon_id = p_salon and m.person_id = public.my_person_id() and m.archived_at is null;
  if mid is null then raise exception 'not a member'; end if;
  if p_to <= p_from or p_to - p_from > interval '45 days' then raise exception 'pick up to 45 days'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', a.id, 'start', a.start_at, 'end', a.end_at, 'staffId', a.staff_id, 'status', a.status, 'source', a.source,
      'note', a.note, 'services', public._appt_services(a.services, a.ticket_id), 'ticketId', a.ticket_id, 'updatedAt', a.updated_at, 'arrivedAt', a.arrived_at,
      'client', jsonb_build_object('id', c.id, 'name', coalesce(nullif(c.name, ''), a.client_name), 'phone', '', 'care', coalesce(c.care, '') <> ''),
      'ticketStatus', (select t.status from public.tickets t where t.id = a.ticket_id),
      'ticketReady', (select t.ready_at is not null from public.tickets t where t.id = a.ticket_id)
    ) order by a.start_at)
    from public.appointments a left join public.clients c on c.id = a.client_id
    where a.salon_id = p_salon and a.staff_id = mid and a.start_at < p_to and a.end_at > p_from), '[]'::jsonb);
end $function$;
