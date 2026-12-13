-- Calendar yellow = "messaged, no reply" (Oliver, Dec 13): appt_list adds messagedAt = the last time a
-- confirm or reminder (text or email) was actually sent for this booking. Same function otherwise.
create or replace function public.appt_list(p_salon uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (
    select public._is_desk(p_salon) as desk,
      (select m.id from public.memberships m where m.salon_id = p_salon and m.person_id = public.my_person_id() and m.archived_at is null) as mid
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'start', a.start_at, 'end', a.end_at, 'staffId', a.staff_id, 'status', a.status, 'source', a.source, 'note', a.note,
    'services', a.services, 'ticketId', a.ticket_id, 'repeatRuleId', a.repeat_rule_id, 'updatedAt', a.updated_at,
    'arrivedAt', a.arrived_at, 'seatReason', a.seat_reason,
    'client', case when a.client_id is null then jsonb_build_object('name', a.client_name, 'phone', '')
              else jsonb_build_object('id', c.id, 'name', coalesce(nullif(c.name, ''), a.client_name),
                'phone', case when me.desk then c.phone else '' end, 'care', c.care <> '', 'textsOk', c.texts_ok) end,
    'ticketStatus', (select t.status from public.tickets t where t.id = a.ticket_id),
    'messagedAt', (select max(r.sent_at) from public.reminders r where r.appointment_id = a.id and r.status = 'sent')
  ) order by a.start_at), '[]'::jsonb)
  from me, public.appointments a left join public.clients c on c.id = a.client_id
  where a.salon_id = p_salon and public.is_member(p_salon) and a.start_at < p_to and a.end_at > p_from
    and (me.desk or a.staff_id = me.mid);
$$;
