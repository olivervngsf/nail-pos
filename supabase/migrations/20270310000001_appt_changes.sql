-- Speed fixes round 2 (Dec 17, load test Run 2: the calendar refresh `appt_list` was the 2nd biggest database load,
-- Owner Numbers `numbers_facts` the slowest owner screen).
--
-- B1 · appt_changes: the calendar asks "what changed since my last look?" instead of re-reading the whole day on every
--      bell. Returns { at, rows, ids }: rows = bookings in the range that changed after p_since (the booking, its ticket,
--      its client or a sent reminder), ids = every booking id still in the range (so the device drops ones that left).
--      p_since null = every row (a full pull). appt_list now reads through it, so both always give the same booking.
-- (A7 tried here too: a one-pass numbers_facts gave the same answer but ran 6x slower on the 50-salon copy, so the
--  current one stays.)

-- When the SERVER last saw a booking change. `updated_at` is the device's own edit time (offline edits arrive later
-- with an older time), so "changed since" needs the server's clock.
alter table public.appointments add column if not exists changed_at timestamptz not null default now();
create or replace function public._appt_changed() returns trigger language plpgsql set search_path = '' as $$
begin new.changed_at := now(); return new; end $$;
drop trigger if exists appt_changed on public.appointments;
create trigger appt_changed before insert or update on public.appointments for each row execute function public._appt_changed();
create index if not exists appts_salon_changed on public.appointments (salon_id, changed_at);

create or replace function public.appt_changes(p_salon uuid, p_from timestamptz, p_to timestamptz, p_since timestamptz default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (
    select public._is_desk(p_salon) as desk,
      (select m.id from public.memberships m where m.salon_id = p_salon and m.person_id = public.my_person_id() and m.archived_at is null) as mid
  ), inr as materialized (
    select a.*, tk.status as tk_status, tk.ready_at as tk_ready_at, tk.ready_by as tk_ready_by, tk.updated_at as tk_updated_at,
      c.id as c_id, c.name as c_name, c.phone as c_phone, c.care as c_care, c.texts_ok as c_texts_ok, c.updated_at as c_updated_at, me.desk
    from me, public.appointments a
      left join public.clients c on c.id = a.client_id
      left join public.tickets tk on tk.id = a.ticket_id
    where a.salon_id = p_salon and public.is_member(p_salon) and a.start_at < p_to and a.end_at > p_from
      and (me.desk or a.staff_id = me.mid)
  )
  select jsonb_build_object(
    'at', now(),
    'ids', coalesce((select jsonb_agg(i.id) from inr i), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', a.id, 'start', a.start_at, 'end', a.end_at, 'staffId', a.staff_id, 'status', a.status, 'source', a.source, 'note', a.note,
      'services', public._appt_services(a.services, a.ticket_id), 'ticketId', a.ticket_id, 'repeatRuleId', a.repeat_rule_id, 'updatedAt', a.updated_at,
      'arrivedAt', a.arrived_at, 'seatReason', a.seat_reason,
      'client', case when a.client_id is null then jsonb_build_object('name', a.client_name, 'phone', '')
                else jsonb_build_object('id', a.c_id, 'name', coalesce(nullif(a.c_name, ''), a.client_name),
                  'phone', case when a.desk then a.c_phone else '' end, 'care', a.c_care <> '', 'textsOk', a.c_texts_ok) end,
      'ticketStatus', a.tk_status,
      'readyAt', case when a.tk_status = 'open' then a.tk_ready_at end,
      'readyBy', case when a.tk_status = 'open' and a.tk_ready_at is not null then (select r.display_name from public.memberships r where r.id = a.tk_ready_by) end,
      'messagedAt', (select max(r.sent_at) from public.reminders r where r.appointment_id = a.id and r.status = 'sent')
    ) order by a.start_at)
    from inr a
    where p_since is null or a.changed_at > p_since or a.tk_updated_at > p_since or a.c_updated_at > p_since
      or exists (select 1 from public.reminders r where r.appointment_id = a.id and r.sent_at > p_since)), '[]'::jsonb));
$$;
revoke all on function public.appt_changes(uuid, timestamptz, timestamptz, timestamptz) from public, anon;
grant execute on function public.appt_changes(uuid, timestamptz, timestamptz, timestamptz) to authenticated;

create or replace function public.appt_list(p_salon uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.appt_changes(p_salon, p_from, p_to, null)->'rows';
$$;

