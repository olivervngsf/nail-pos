-- Speed: client list + Numbers (Dec 17, after load test Run 3).
-- Same answers, less work. Each fix stops a query from reading every salon's rows:
--  1. _client_facts reads ticket lines of THIS salon only (was: every salon's lines, then joined).
--  2. client_list checks "may this person see full phones?" once, not once per row (300 rows = 300 checks, ~90 ms),
--     and reads this salon's clients only.
--  3. numbers_facts "lost clients" reads this salon's clients only.
--  4. Index payments (salon_id, at): Numbers' gift-card part and day totals no longer read every payment.

create index if not exists payments_salon_at on public.payments (salon_id, at);

-- plpgsql with two plain queries: the old "p_client is null or …" filter made the planner guess
-- 14 tickets per salon and loop 600 × 300 times (~40 ms instead of ~13 ms).
create or replace function public._client_facts(p_salon uuid, p_client uuid default null)
returns table(client_id uuid, visits integer, spent bigint, tips bigint, first_visit timestamptz, last_visit timestamptz,
  gap_days numeric, usual_service text, usual_staff_name text, gift_cents bigint)
language plpgsql stable security definer set search_path = '' as $function$
#variable_conflict use_column
begin
  if p_client is null then
    return query
with t as materialized (
    select t.id, t.client_id, t.paid_at, t.subtotal_cents - t.discount_cents as svc, t.tip_cents
    from public.tickets t where t.salon_id = p_salon and t.status = 'paid' and t.client_id is not null 
  ), agg as (
    select client_id, count(*)::int as visits, sum(svc)::bigint as spent, sum(tip_cents)::bigint as tips,
           min(paid_at) as first_visit, max(paid_at) as last_visit,
           case when count(*) > 1 then extract(epoch from max(paid_at) - min(paid_at)) / 86400 / (count(*) - 1) end as gap_days
    from t group by client_id
  ), lines as materialized (
    select t.client_id, t.paid_at, l.name, l.staff_id from t join public.ticket_lines l on l.ticket_id = t.id
    where l.salon_id = p_salon and l.kind = 'service' and l.removed_at is null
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
    where g.salon_id = p_salon and g.status = 'active' and g.client_id is not null  group by g.client_id
  )
  select c.id, coalesce(a.visits, 0), coalesce(a.spent, 0), coalesce(a.tips, 0), a.first_visit, a.last_visit, round(a.gap_days, 1),
    us.name, coalesce(um.display_name, st.display_name), coalesce(gf.cents, 0)
  from public.clients c
  left join agg a on a.client_id = c.id
  left join usvc us on us.client_id = c.id
  left join ustaff st on st.client_id = c.id
  left join public.memberships um on um.id = c.usual_staff
  left join gift gf on gf.client_id = c.id
  where c.salon_id = p_salon and c.archived_at is null ;
  else
    return query
with t as materialized (
    select t.id, t.client_id, t.paid_at, t.subtotal_cents - t.discount_cents as svc, t.tip_cents
    from public.tickets t where t.salon_id = p_salon and t.status = 'paid' and t.client_id is not null and t.client_id = p_client
  ), agg as (
    select client_id, count(*)::int as visits, sum(svc)::bigint as spent, sum(tip_cents)::bigint as tips,
           min(paid_at) as first_visit, max(paid_at) as last_visit,
           case when count(*) > 1 then extract(epoch from max(paid_at) - min(paid_at)) / 86400 / (count(*) - 1) end as gap_days
    from t group by client_id
  ), lines as materialized (
    select t.client_id, t.paid_at, l.name, l.staff_id from t join public.ticket_lines l on l.ticket_id = t.id
    where l.salon_id = p_salon and l.kind = 'service' and l.removed_at is null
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
    where g.salon_id = p_salon and g.status = 'active' and g.client_id is not null and g.client_id = p_client group by g.client_id
  )
  select c.id, coalesce(a.visits, 0), coalesce(a.spent, 0), coalesce(a.tips, 0), a.first_visit, a.last_visit, round(a.gap_days, 1),
    us.name, coalesce(um.display_name, st.display_name), coalesce(gf.cents, 0)
  from public.clients c
  left join agg a on a.client_id = c.id
  left join usvc us on us.client_id = c.id
  left join ustaff st on st.client_id = c.id
  left join public.memberships um on um.id = c.usual_staff
  left join gift gf on gf.client_id = c.id
  where c.salon_id = p_salon and c.archived_at is null and c.id = p_client;
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.client_list(p_salon uuid, p_filter text DEFAULT 'all'::text, p_q text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ms timestamptz; q text := lower(trim(coalesce(p_q, ''))); digits text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g');
  num int := case when trim(coalesce(p_q, '')) ~ '^#?\d{1,6}$' then regexp_replace(p_q, '\D', '', 'g')::int end; out jsonb; sees boolean;
begin
  if not public.is_member(p_salon) then raise exception 'not allowed'; end if;
  sees := public._sees_contact(p_salon);
  select date_trunc('month', now() at time zone time_zone) at time zone time_zone into ms from public.salons where id = p_salon;
  with f as (
    select c.id, c.number, c.name, c.phone, c.birthday, c.created_at, c.care, x.*,
      public._client_tag(x.visits, x.last_visit, x.gap_days, x.first_visit, c.created_at, ms) as tag
    from public.clients c join public._client_facts(p_salon) x on x.client_id = c.id
    where c.salon_id = p_salon
  ), s as (
    select * from f where (q = '' or lower(name) like '%' || q || '%' or number = num
      or (left(trim(p_q), 1) <> '#' and length(digits) >= 3 and regexp_replace(coalesce(phone, ''), '\D', '', 'g') like '%' || digits || '%' and (sees or (public._is_desk(p_salon) and length(digits) >= 7) or (length(digits) = 4 and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 4) = digits))))
  )
  select jsonb_build_object(
    'counts', jsonb_build_object(
      'all', (select count(*) from f), 'regular', (select count(*) from f where tag in ('regular', 'lost')), 'lost', (select count(*) from f where tag = 'lost'),
      'new', (select count(*) from f where tag = 'new'),
      'bday', (select count(*) from f where extract(month from birthday) = extract(month from now() at time zone 'UTC')),
      'gift', (select count(*) from f where gift_cents > 0)),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'number', number, 'name', name, 'phone', case when phone is null or phone = '' then coalesce(phone, '') when sees then phone else '••' || right(regexp_replace(phone, '\D', '', 'g'), 4) end, 'tag', tag, 'visits', visits, 'last_visit', last_visit,
        'usual_service', usual_service, 'usual_staff', usual_staff_name, 'gap_days', gap_days, 'care', care <> '', 'care_note', care, 'gift_cents', gift_cents, 'spent', spent)
        order by case when number = num then 0 else 1 end, case when p_filter = 'lost' then extract(epoch from now() - last_visit) end desc nulls last, last_visit desc nulls last, name)
      from (select * from s where case p_filter
          when 'regular' then tag in ('regular', 'lost') when 'lost' then tag = 'lost' when 'new' then tag = 'new'
          when 'bday' then extract(month from birthday) = extract(month from now() at time zone 'UTC')
          when 'gift' then gift_cents > 0 else true end
        order by last_visit desc nulls last limit 300) r), '[]'::jsonb)
  ) into out;
  return out;
end $function$;

CREATE OR REPLACE FUNCTION public.numbers_facts(p_salon uuid, p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare tz text; ms timestamptz;
begin
  if not public.is_owner(p_salon) then raise exception 'not allowed'; end if;
  if p_to <= p_from or p_to - p_from > interval '800 days' then raise exception 'range too long'; end if;
  select time_zone into tz from public.salons where id = p_salon;
  ms := date_trunc('month', now() at time zone tz) at time zone tz;
  return jsonb_build_object(
    'staff', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name) order by m.display_name)
      from public.memberships m where m.salon_id = p_salon and m.archived_at is null), '[]'),
    'tickets', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'paidAt', t.paid_at, 'client', t.client_id,
        'newClient', t.client_id is not null and not exists (select 1 from public.tickets o where o.client_id = t.client_id and o.status = 'paid' and o.paid_at < t.paid_at),
        'source', (select a.source from public.appointments a where a.client_id = t.client_id order by a.created_at limit 1),
        'sales', coalesce((select sum(l.amount_cents) from public.ticket_lines l where l.ticket_id = t.id and l.removed_at is null and l.kind in ('service', 'discount', 'loyalty_reward')), 0),
        'tips', coalesce((select sum(l.amount_cents) from public.ticket_lines l where l.ticket_id = t.id and l.removed_at is null and l.kind = 'tip'), 0),
        'giftSold', coalesce((select sum(l.amount_cents) from public.ticket_lines l where l.ticket_id = t.id and l.removed_at is null and l.kind = 'gift_sale'), 0),
        'fees', coalesce((select sum(p.fee_cents) from public.payments p where p.ticket_id = t.id and p.status = 'paid'), 0),
        -- Booked their next visit the same day (before leaving).
        'rebooked', t.client_id is not null and exists (select 1 from public.appointments a where a.client_id = t.client_id and a.start_at > t.paid_at
          and a.status not in ('canceled', 'no_show', 'walked_out') and (a.created_at at time zone tz)::date = (t.paid_at at time zone tz)::date),
        'lines', coalesce((select jsonb_agg(jsonb_build_object('staff', l.staff_id, 'cents', l.amount_cents, 'kind', l.kind, 'name', l.name, 'service', l.service_id))
          from public.ticket_lines l where l.ticket_id = t.id and l.removed_at is null and l.kind in ('service', 'tip')), '[]')) order by t.paid_at)
      from public.tickets t where t.salon_id = p_salon and t.status = 'paid' and t.paid_at >= p_from and t.paid_at < p_to), '[]'),
    'walkins', coalesce((select jsonb_agg(jsonb_build_object('came', coalesce(a.arrived_at, a.start_at),
        'seatedAt', case when a.status in ('arrived', 'done') then a.start_at end, 'walkedOut', a.status = 'walked_out'))
      from public.appointments a where a.salon_id = p_salon and a.source in ('kiosk', 'walk_in')
        and coalesce(a.arrived_at, a.start_at) >= p_from and coalesce(a.arrived_at, a.start_at) < p_to), '[]'),
    -- Clock-in → next clock event (an open shift runs to now, at most 12 hours).
    'shifts', coalesce((select jsonb_agg(jsonb_build_object('staff', s.membership_id, 'from', s.at, 'to', s.until))
      from (select e.membership_id, e.at, e.kind,
              coalesce(case when lead(e.kind) over w = 'out' then lead(e.at) over w end,
                       least(now(), e.at + interval '12 hours', coalesce(lead(e.at) over w, 'infinity'))) as until
            from public.clock_events e where e.salon_id = p_salon and e.at >= p_from - interval '1 day' and e.at < p_to
            window w as (partition by e.membership_id order by e.at)) s
      where s.kind = 'in' and s.until > p_from), '[]'),
    'noShows', coalesce((select jsonb_agg(jsonb_build_object('at', a.start_at,
        'cents', coalesce((select sum((x->>'cents')::bigint) from jsonb_array_elements(a.services) x), 0)))
      from public.appointments a where a.salon_id = p_salon and a.status = 'no_show' and a.start_at >= p_from and a.start_at < p_to), '[]'),
    'visits', coalesce((select jsonb_agg(jsonb_build_object('client', t.client_id, 'at', t.paid_at))
      from public.tickets t where t.salon_id = p_salon and t.status = 'paid' and t.client_id is not null
        and t.paid_at >= p_from - interval '84 days' and t.paid_at < p_to), '[]'),
    'giftUsed', coalesce((select jsonb_agg(jsonb_build_object('at', p.at, 'cents', p.amount_cents))
      from public.payments p where p.salon_id = p_salon and p.method = 'gift_card' and p.status = 'paid' and p.at >= p_from and p.at < p_to), '[]'),
    'lost', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'lastVisit', f.last_visit, 'gapDays', round(f.gap_days), 'last4', right(c.phone, 4), 'textsOk', c.texts_ok, 'avgCents', case when f.visits > 0 then f.spent / f.visits end) order by f.last_visit)
      from public.clients c join public._client_facts(p_salon) f on f.client_id = c.id
      where c.salon_id = p_salon and c.archived_at is null and public._client_tag(f.visits, f.last_visit, f.gap_days, f.first_visit, c.created_at, ms) = 'lost'), '[]'));
end $function$;

revoke execute on function public._client_facts(uuid, uuid) from public, anon, authenticated;

-- Numbers is one big statement: planning it fresh each time cost ~100 ms (more than running it).
-- Plan it once per connection and reuse.
alter function public.numbers_facts(uuid, timestamptz, timestamptz) set plan_cache_mode = force_generic_plan;
