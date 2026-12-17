-- Speed fixes A1, A2, A3, A9 (Speed fix list, Dec 17).
-- A1: bookings by tech + time (booking page, tech calendar, overlap checks).
create index if not exists appts_staff_start on public.appointments (staff_id, start_at);
-- A3: booking ↔ ticket (Booking = ticket, ready to pay, seat).
create index if not exists appts_ticket on public.appointments (ticket_id) where ticket_id is not null;
-- A9: reminders of one booking (desk saves move / skip them).
create index if not exists reminders_appt on public.reminders (appointment_id);

-- A2: free start times in ONE pass. Before: one lookup per 15-min slot per tech
-- (~40 slots × techs). Now: the day's busy blocks are read once, then matched in memory.
create or replace function public._free_starts_skip(p_salon uuid, p_day date, p_staff uuid, p_minutes int, p_public boolean, p_skip uuid[])
returns table (start_min int, staff_ids uuid[])
language plpgsql stable security definer set search_path = '' as $$
declare s public.salons; h public.salon_hours; tz text; open_m int; close_m int; now_local timestamp; last_m int; first_m int;
  day_from timestamptz; day_to timestamptz;
begin
  select * into s from public.salons where id = p_salon;
  tz := s.time_zone;
  now_local := now() at time zone tz;
  select * into h from public.salon_hours where salon_id = p_salon and weekday = extract(isodow from p_day)::int - 1;
  if h.salon_id is null or not h.is_open or p_minutes is null or p_minutes < 5 then return; end if;
  if p_public and (p_day < now_local::date or p_day > now_local::date + coalesce((s.booking_settings->>'days_ahead')::int, 30)) then return; end if;
  open_m := extract(hour from h.opens) * 60 + extract(minute from h.opens);
  close_m := extract(hour from h.closes) * 60 + extract(minute from h.closes);
  last_m := close_m - p_minutes;
  if p_public and p_day = now_local::date then
    last_m := least(last_m, close_m - coalesce((s.booking_settings->>'latest_before_close')::int, 60));
  end if;
  first_m := case when p_day > now_local::date then open_m
    else greatest(open_m, (extract(hour from now_local) * 60 + extract(minute from now_local))::int
      + (case when p_public then coalesce((s.booking_settings->>'min_notice')::int, 30) else 0 end)) end;
  day_from := (p_day + make_interval(mins => open_m))::timestamp at time zone tz;
  day_to := (p_day + make_interval(mins => close_m))::timestamp at time zone tz;
  return query
    with techs as materialized (
      select mm.id, mm.display_name from public.memberships mm
      where mm.salon_id = p_salon and mm.archived_at is null and mm.role = 'tech' and (p_staff is null or mm.id = p_staff)
    ), busy as materialized (
      select a.staff_id, a.start_at, a.end_at from public.appointments a
      where a.staff_id in (select id from techs)
        and a.start_at < day_to and a.end_at > day_from
        and a.status not in ('canceled', 'no_show', 'walked_out')
        and not (a.id = any (coalesce(p_skip, '{}')))
    ), slots as (
      -- same grid as before: open + every 15 min, only times not in the past / inside notice
      select g.m from generate_series(open_m, last_m, 15) g(m) where g.m >= first_m
    )
    select sl.m, array_agg(t.id order by t.display_name)
    from slots sl cross join techs t
    where not exists (select 1 from busy b where b.staff_id = t.id
      and b.start_at < ((p_day + make_interval(mins => sl.m + p_minutes))::timestamp at time zone tz)
      and b.end_at > ((p_day + make_interval(mins => sl.m))::timestamp at time zone tz))
    group by sl.m order by sl.m;
end $$;
revoke execute on function public._free_starts_skip(uuid, date, uuid, int, boolean, uuid[]) from public, anon, authenticated;

-- A4 + A5: client facts in one pass (before: two lookups per client over every paid ticket),
-- and one client's facts without working out the whole salon (client profile).
drop function if exists public._client_facts(uuid);
create or replace function public._client_facts(p_salon uuid, p_client uuid default null)
returns table(client_id uuid, visits integer, spent bigint, tips bigint, first_visit timestamptz, last_visit timestamptz, gap_days numeric, usual_service text, usual_staff_name text, gift_cents bigint)
language sql stable security definer set search_path to '' as $$
  with t as materialized (
    select t.id, t.client_id, t.paid_at, t.subtotal_cents - t.discount_cents as svc, t.tip_cents
    from public.tickets t where t.salon_id = p_salon and t.status = 'paid' and t.client_id is not null and (p_client is null or t.client_id = p_client)
  ), agg as (
    select client_id, count(*)::int as visits, sum(svc)::bigint as spent, sum(tip_cents)::bigint as tips,
           min(paid_at) as first_visit, max(paid_at) as last_visit,
           case when count(*) > 1 then extract(epoch from max(paid_at) - min(paid_at)) / 86400 / (count(*) - 1) end as gap_days
    from t group by client_id
  ), lines as materialized (
    select t.client_id, t.paid_at, l.name, l.staff_id from t join public.ticket_lines l on l.ticket_id = t.id
    where l.kind = 'service' and l.removed_at is null
  ), usvc as (
    select distinct on (client_id) client_id, name from (
      select client_id, name, count(*) as n, max(paid_at) as mp from lines group by client_id, name) x
    order by client_id, n desc, mp desc
  ), ustaff as (
    select distinct on (client_id) client_id, display_name from (
      select l.client_id, m.display_name, count(*) as n from lines l join public.memberships m on m.id = l.staff_id
      group by l.client_id, m.display_name) x
    order by client_id, n desc
  ), gift as (
    select g.client_id, sum(x.change_cents)::bigint as cents from public.gift_cards g join public.gift_card_ledger x on x.card_id = g.id
    where g.salon_id = p_salon and g.status = 'active' and g.client_id is not null and (p_client is null or g.client_id = p_client) group by g.client_id
  )
  select c.id, coalesce(a.visits, 0), coalesce(a.spent, 0), coalesce(a.tips, 0), a.first_visit, a.last_visit, round(a.gap_days, 1),
    us.name, coalesce(um.display_name, st.display_name), coalesce(gf.cents, 0)
  from public.clients c
  left join agg a on a.client_id = c.id
  left join usvc us on us.client_id = c.id
  left join ustaff st on st.client_id = c.id
  left join public.memberships um on um.id = c.usual_staff
  left join gift gf on gf.client_id = c.id
  where c.salon_id = p_salon and c.archived_at is null and (p_client is null or c.id = p_client);
$$;
revoke execute on function public._client_facts(uuid, uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.client_profile(p_client uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.clients; x record; ms timestamptz; adm boolean;
begin
  select * into c from public.clients where id = p_client;
  if c.id is null or not public.is_member(c.salon_id) then raise exception 'not allowed'; end if;
  adm := public.is_admin(c.salon_id);
  select date_trunc('month', now() at time zone time_zone) at time zone time_zone into ms from public.salons where id = c.salon_id;
  select * into x from public._client_facts(c.salon_id, c.id) f where f.client_id = c.id;
  return jsonb_build_object(
    'id', c.id, 'number', c.number, 'name', c.name, 'phone', public._viewer_phone(c.salon_id, c.phone), 'email', public._viewer_email(c.salon_id, c.email), 'language', c.language, 'texts_ok', c.texts_ok,
    'birthday', c.birthday, 'since', coalesce(x.first_visit, c.created_at), 'notes', c.notes, 'care', c.care, 'shape', c.shape, 'colors', c.colors,
    'care_by', (select m.display_name from public.memberships m where m.id = c.care_by), 'care_at', c.care_at,
    'private_note', case when adm then coalesce((select jsonb_build_object('body', v.body, 'by', m.display_name, 'at', v.at)
        from public.client_private v left join public.memberships m on m.id = v.author where v.client_id = c.id and v.body <> ''), 'null'::jsonb) end,
    'can_edit', adm,
    'points', public._client_points(c.id),
    'usual_staff_id', c.usual_staff, 'usual_staff', x.usual_staff_name, 'usual_service', x.usual_service,
    'tag', public._client_tag(x.visits, x.last_visit, x.gap_days, x.first_visit, c.created_at, ms),
    'stats', jsonb_build_object('visits', x.visits, 'spent', x.spent, 'avg', case when x.visits > 0 then x.spent / x.visits else 0 end,
      'avg_tip', case when x.visits > 0 then x.tips / x.visits else 0 end, 'tips', x.tips, 'gap_days', x.gap_days, 'last_visit', x.last_visit),
    'gift_cards', coalesce((select jsonb_agg(jsonb_build_object('last4', g.last4, 'balance_cents', public._gift_balance(g.id), 'sold_at', g.sold_at) order by g.sold_at desc)
      from public.gift_cards g where g.client_id = c.id and g.status = 'active'), '[]'::jsonb),
    'notes_log', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'ticket_id', n.ticket_id, 'by', m.display_name, 'at', n.at) order by n.at desc)
      from public.client_notes n left join public.memberships m on m.id = n.author where n.client_id = c.id), '[]'::jsonb),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'path', p.path, 'ticket_id', p.ticket_id, 'at', p.at, 'by', m.display_name) order by p.at desc)
      from public.client_photos p left join public.memberships m on m.id = p.taken_by where p.client_id = c.id and p.removed_at is null), '[]'::jsonb),
    'visits', coalesce((select jsonb_agg(v order by v->>'at' desc) from (
      select jsonb_build_object('ticket_id', t.id, 'number', t.number, 'at', t.paid_at, 'status', t.status,
        'services', (select jsonb_agg(jsonb_build_object('name', l.name, 'cents', l.amount_cents, 'minutes', l.minutes, 'staff', m.display_name) order by l.sort)
                     from public.ticket_lines l left join public.memberships m on m.id = l.staff_id where l.ticket_id = t.id and l.kind = 'service' and l.removed_at is null),
        'subtotal', t.subtotal_cents, 'discount', t.discount_cents, 'tip', t.tip_cents, 'total', t.total_cents,
        'payments', (select jsonb_agg(jsonb_build_object('method', p.method, 'cents', p.amount_cents, 'fee', p.fee_cents, 'brand', p.card_brand, 'last4', p.card_last4))
                     from public.payments p where p.ticket_id = t.id and p.status in ('paid', 'refunded'))) as v
      from public.tickets t where t.client_id = c.id and t.status in ('paid', 'refunded') order by t.paid_at desc limit 100) z), '[]'::jsonb)
  );
end $function$

;
