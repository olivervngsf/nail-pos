-- Ready to pay (Dec 14, Oliver: "the tech clicked Finish and the front desk had no way to know").
-- 1. appt_list adds readyAt + readyBy (the tech's name) from the booking's ticket, so the calendar + booking drawer show
--    "Ready to pay" the moment the tech taps Finish (tech_ready), not only when the booked time runs out.
-- 2. ready_tickets(salon) = open tickets a tech finished in the last 12 hours (desk roles only). Desk screens check it every
--    15 s and show "Kim finished Trang · $85 · Charge" with a ding. Works on a QR salon device too (no person needed).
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

create or replace function public.ready_tickets(p_salon uuid)
returns table (id uuid, number integer, client_name text, cents bigint, ready_at timestamptz, ready_by text, appt_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._is_desk(p_salon) then raise exception 'desk only'; end if;
  return query
  select t.id, t.number::integer, coalesce(nullif(c.name, ''), nullif(t.client_name, ''), '')::text,
         greatest(0, coalesce((select sum(l.amount_cents) filter (where l.kind = 'service') + coalesce(sum(l.amount_cents) filter (where l.kind = 'discount'), 0)
                                 from public.ticket_lines l where l.ticket_id = t.id and l.removed_at is null), 0))::bigint,
         t.ready_at, coalesce(m.display_name, '')::text,
         (select a.id from public.appointments a where a.ticket_id = t.id limit 1)
    from public.tickets t
    left join public.clients c on c.id = t.client_id
    left join public.memberships m on m.id = t.ready_by
   where t.salon_id = p_salon and t.status = 'open' and t.ready_at is not null and t.ready_at > now() - interval '12 hours'
   order by t.ready_at;
end $$;
revoke all on function public.ready_tickets(uuid) from public, anon;
grant execute on function public.ready_tickets(uuid) to authenticated;
