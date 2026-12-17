-- Activity: old check-ins stop asking for Start (Dec 17, Oliver: "things in the past still show Needs me + Start").
-- A check-in now says whether the visit was already handled (a ticket was opened, or the booking moved on), and
-- finished / paid rows carry the booking id so the app can fold one visit into ONE row (Booked → Here → Paid).
-- Only the check-in, ready and paid parts change; the rest is the same as 20270228000001_activity_moved.
create index if not exists appointments_ticket on public.appointments (ticket_id) where ticket_id is not null;

create or replace function public.my_activity(p_salon uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  desk boolean := public._is_desk(p_salon);
  boss boolean := public.is_admin(p_salon);
  me uuid;
  lo timestamptz := now() - interval '30 days';
  items jsonb;
  seen timestamptz;
begin
  if not public.is_member(p_salon) then raise exception 'not allowed' using errcode = '42501'; end if;
  select m.id into me from public.memberships m
   where m.salon_id = p_salon and m.person_id = public.my_person_id() and m.archived_at is null limit 1;
  if not desk and me is null then return jsonb_build_object('items', '[]'::jsonb, 'readAt', null); end if;

  with f as (
    -- A tech finished: Ready to pay.
    select 'ready:' || t.id || '@' || t.ready_at as id, 'ready' as type, 'needs' as grp, t.ready_at as at,
           jsonb_build_object('ticketId', t.id, 'number', t.number, 'client', coalesce(nullif(t.client_name, ''), c.name, ''), 'by', coalesce(r.display_name, ''),
             'byMe', t.ready_by = me, 'open', t.status = 'open',
             'apptId', (select a2.id from public.appointments a2 where a2.ticket_id = t.id and a2.salon_id = p_salon limit 1),
             'cents', case when t.total_cents > 0 then t.total_cents else coalesce((select sum(l.amount_cents) from public.ticket_lines l
                        where l.ticket_id = t.id and l.kind <> 'tip' and l.removed_at is null), 0) end) as d
      from public.tickets t
      left join public.clients c on c.id = t.client_id
      left join public.memberships r on r.id = t.ready_by
     where t.salon_id = p_salon and t.ready_at >= lo and (desk or t.ready_by = me)
    union all
    -- A client checked in.
    -- handled = a ticket was opened for it, or the booking is no longer waiting (done, no-show, cancelled …).
    select 'checkin:' || a.id, 'checkin',
           case when a.ticket_id is not null or a.status not in ('booked', 'confirmed', 'arrived') then 'bookings' else 'needs' end,
           a.arrived_at,
           jsonb_build_object('apptId', a.id, 'client', coalesce(nullif(a.client_name, ''), c.name, ''), 'tech', coalesce(s.display_name, ''),
             'mine', a.staff_id = me, 'start', a.start_at, 'ticketId', a.ticket_id, 'status', a.status,
             'handled', a.ticket_id is not null or a.status not in ('booked', 'confirmed', 'arrived'),
             'services', coalesce((select string_agg(x->>'name', ', ') from jsonb_array_elements(a.services) x), ''))
      from public.appointments a
      left join public.clients c on c.id = a.client_id
      left join public.memberships s on s.id = a.staff_id
     where a.salon_id = p_salon and a.arrived_at >= lo and a.status <> 'blocked' and (desk or a.staff_id = me)
    union all
    -- New booking someone else made: online for the desk; any booking for a tech that they didn't make.
    select 'booking:' || a.id, 'booking', 'bookings', a.created_at,
           jsonb_build_object('apptId', a.id, 'client', coalesce(nullif(a.client_name, ''), c.name, ''), 'tech', coalesce(s.display_name, ''),
             'start', a.start_at, 'source', a.source, 'status', a.status)
      from public.appointments a
      left join public.clients c on c.id = a.client_id
      left join public.memberships s on s.id = a.staff_id
     where a.salon_id = p_salon and a.created_at >= lo and a.status <> 'blocked' and a.source <> 'walk_in'
       and (case when desk then a.source in ('web', 'google', 'staff') else a.staff_id = me and a.created_by is distinct from me end)
    union all
    -- A booking cancelled (desk: all; tech: own).
    select 'cancel:' || a.id, 'cancel', 'bookings', a.updated_at,
           jsonb_build_object('apptId', a.id, 'client', coalesce(nullif(a.client_name, ''), c.name, ''), 'tech', coalesce(s.display_name, ''), 'start', a.start_at)
      from public.appointments a
      left join public.clients c on c.id = a.client_id
      left join public.memberships s on s.id = a.staff_id
     where a.salon_id = p_salon and a.status = 'canceled' and a.updated_at >= lo
       and (desk or (a.staff_id = me and a.created_by is distinct from me))
    union all
    -- A booking moved to a new time or tech (desk: every move someone else made; tech: own bookings, not moved by them).
    select 'moved:' || mv.id, 'moved', 'bookings', mv.at,
           jsonb_build_object('apptId', a.id, 'client', coalesce(nullif(a.client_name, ''), c.name, ''), 'tech', coalesce(s.display_name, ''),
             'start', mv.to_start, 'from', mv.from_start, 'fromTech', coalesce(fs.display_name, ''), 'by', coalesce(mv.by_kind, ''))
      from (select distinct on (m.appt_id) m.* from public.appt_moves m  -- one row per booking: its latest move
             where m.salon_id = p_salon and m.at >= lo and m.by_person is distinct from public.my_person_id()
             order by m.appt_id, m.at desc) mv
      join public.appointments a on a.id = mv.appt_id
      left join public.clients c on c.id = a.client_id
      left join public.memberships s on s.id = mv.to_staff
      left join public.memberships fs on fs.id = mv.from_staff
     where a.status not in ('canceled', 'no_show', 'walked_out', 'blocked')
       and (desk or mv.to_staff = me or mv.from_staff = me)
    union all
    -- Paid (owner/manager: every ticket; tech: tickets they worked, with their own tip).
    select 'paid:' || t.id, 'paid', 'money', t.paid_at,
           jsonb_build_object('ticketId', t.id, 'number', t.number, 'client', coalesce(nullif(t.client_name, ''), c.name, ''), 'cents', t.total_cents,
             'tip', case when boss then t.tip_cents else coalesce((select sum(l.amount_cents) from public.ticket_lines l
                      where l.ticket_id = t.id and l.kind = 'tip' and l.staff_id = me and l.removed_at is null), 0) end,
             'refunded', t.status = 'refunded',
             'apptId', (select a2.id from public.appointments a2 where a2.ticket_id = t.id and a2.salon_id = p_salon limit 1))
      from public.tickets t
      left join public.clients c on c.id = t.client_id
     where t.salon_id = p_salon and t.paid_at >= lo and t.status in ('paid', 'refunded')
       and (boss or (me is not null and exists (select 1 from public.ticket_lines l where l.ticket_id = t.id and l.staff_id = me and l.removed_at is null)))
    union all
    -- Owner/manager alerts (Settings → Notifications).
    select 'system:' || q.id, 'system', 'system', q.at, jsonb_build_object('kind', q.kind, 'title', q.title, 'body', q.body)
      from public.notify_queue q
     where boss and q.salon_id = p_salon and q.at >= lo
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'type', type, 'group', grp, 'at', at) || d order by at desc), '[]'::jsonb) into items
    from (select * from f order by at desc limit 200) x;

  select r.read_at into seen from public.activity_reads r where r.auth_uid = (select auth.uid()) and r.salon_id = p_salon;
  return jsonb_build_object('items', items, 'readAt', seen);
end $$;

revoke all on function public.my_activity(uuid) from public, anon;
grant execute on function public.my_activity(uuid) to authenticated;
