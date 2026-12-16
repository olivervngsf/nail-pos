-- Activity (Dec 15, Oliver: "an activities tab like alerts… any action, all in one place"; picked C = Activity replaces the
-- Bell). One read-only feed per person, built on the server from what already happened, so it is the same on every
-- device and nothing is lost when a pop-up leaves. No new copies of the facts: tickets, appointments and notify_queue
-- are the source. Read / unread = one time per login per salon (activity_reads, keyed by auth uid so a QR salon
-- device has its own). Last 30 days, newest first, at most 200.
--   needs:    a tech finished (Ready to pay) · a client checked in
--   bookings: new booking from online / a tech's phone · a booking cancelled
--   money:    a ticket paid (owner/manager: all; tech: tickets they worked, with their tip)
--   system:   owner/manager alerts (notify_queue: refund, discount, drawer, PIN lock, plan, credit)
-- Who sees what: desk roles (owner, manager, front desk, desk devices) = the salon; a tech = only their own.

do $mig$
declare cur text[] := public._slug_reserved(); add text[] := array['activity']; w text;
begin
  foreach w in array add loop if not w = any(cur) then cur := cur || w; end if; end loop;
  execute format($f$create or replace function public._slug_reserved() returns text[] language sql immutable set search_path = '' as $b$ select %L::text[]; $b$$f$, cur);
end $mig$;

create table if not exists public.activity_reads (
  auth_uid uuid not null,
  salon_id uuid not null references public.salons(id),
  read_at timestamptz not null default now(),
  primary key (auth_uid, salon_id)
);
alter table public.activity_reads enable row level security; -- no policies: RPCs only

create index if not exists tickets_salon_ready on public.tickets (salon_id, ready_at) where ready_at is not null;
create index if not exists tickets_salon_paid on public.tickets (salon_id, paid_at) where paid_at is not null;
create index if not exists appts_salon_created on public.appointments (salon_id, created_at);
create index if not exists appts_salon_arrived on public.appointments (salon_id, arrived_at) where arrived_at is not null;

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
             'cents', case when t.total_cents > 0 then t.total_cents else coalesce((select sum(l.amount_cents) from public.ticket_lines l
                        where l.ticket_id = t.id and l.kind <> 'tip' and l.removed_at is null), 0) end) as d
      from public.tickets t
      left join public.clients c on c.id = t.client_id
      left join public.memberships r on r.id = t.ready_by
     where t.salon_id = p_salon and t.ready_at >= lo and (desk or t.ready_by = me)
    union all
    -- A client checked in.
    select 'checkin:' || a.id, 'checkin', 'needs', a.arrived_at,
           jsonb_build_object('apptId', a.id, 'client', coalesce(nullif(a.client_name, ''), c.name, ''), 'tech', coalesce(s.display_name, ''),
             'mine', a.staff_id = me, 'start', a.start_at,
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
    -- Paid (owner/manager: every ticket; tech: tickets they worked, with their own tip).
    select 'paid:' || t.id, 'paid', 'money', t.paid_at,
           jsonb_build_object('ticketId', t.id, 'number', t.number, 'client', coalesce(nullif(t.client_name, ''), c.name, ''), 'cents', t.total_cents,
             'tip', case when boss then t.tip_cents else coalesce((select sum(l.amount_cents) from public.ticket_lines l
                      where l.ticket_id = t.id and l.kind = 'tip' and l.staff_id = me and l.removed_at is null), 0) end,
             'refunded', t.status = 'refunded')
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

create or replace function public.my_activity_read(p_salon uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t timestamptz := now();
begin
  if not public.is_member(p_salon) or (select auth.uid()) is null then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.activity_reads (auth_uid, salon_id, read_at) values ((select auth.uid()), p_salon, t)
    on conflict (auth_uid, salon_id) do update set read_at = excluded.read_at;
  return t;
end $$;

revoke all on function public.my_activity(uuid) from public, anon;
revoke all on function public.my_activity_read(uuid) from public, anon;
grant execute on function public.my_activity(uuid) to authenticated;
grant execute on function public.my_activity_read(uuid) to authenticated;
