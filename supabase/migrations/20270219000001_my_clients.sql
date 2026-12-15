-- Tech phone 4/5 · My clients + Rebook (Dec 14, Oliver: "search the name client … rebooking").
-- A tech sees ONLY the clients they did (a paid ticket line of theirs) or have booked, with the phone as ••last 4.
-- Rebook = book that client again by id (no phone needed on the tech's phone). my_regulars stops sending full phones.

-- Is this client one of mine? (served on a paid ticket, or booked with me)
create or replace function public._my_client(p_salon uuid, p_client uuid, p_me uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_me is not null and p_client is not null and (
    exists (select 1 from public.ticket_lines l join public.tickets t on t.id = l.ticket_id
             where l.salon_id = p_salon and l.staff_id = p_me and l.kind = 'service' and l.removed_at is null
               and t.client_id = p_client and t.status = 'paid')
    or exists (select 1 from public.appointments a where a.salon_id = p_salon and a.staff_id = p_me and a.client_id = p_client));
$$;
revoke all on function public._my_client(uuid, uuid, uuid) from public, anon, authenticated;

-- My clients: newest first, up to 300. p_q = part of the name, the last 4 of the phone, or #number.
-- Per client: visits with me, last visit + what I did, my usual gap (days, 2+ visits), when they're due back,
-- and their next booking with me (so "due back" never nags about someone already booked).
create or replace function public.my_clients(p_salon uuid, p_q text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $function$
declare me uuid := public._me_in(p_salon); q text := lower(trim(coalesce(p_q, ''))); digits text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g');
begin
  if me is null then raise exception 'not a member'; end if;
  return coalesce((
    with visits as (
      select t.client_id cid, t.id tid, t.paid_at at
      from public.tickets t
      where t.salon_id = p_salon and t.status = 'paid' and t.client_id is not null
        and exists (select 1 from public.ticket_lines l where l.ticket_id = t.id and l.staff_id = me and l.kind = 'service' and l.removed_at is null)
    ), booked as (
      select distinct a.client_id cid from public.appointments a where a.salon_id = p_salon and a.staff_id = me and a.client_id is not null
    ), mine as (
      select cid from visits union select cid from booked
    ), per as (
      select c.id, c.name, c.phone, c.number, coalesce(c.care, '') <> '' care,
        (select count(*) from visits v where v.cid = c.id) n,
        (select max(v.at) from visits v where v.cid = c.id) last_at,
        (select min(v.at) from visits v where v.cid = c.id) first_at,
        (select v.tid from visits v where v.cid = c.id order by v.at desc limit 1) last_tid,
        (select a.start_at from public.appointments a where a.salon_id = p_salon and a.staff_id = me and a.client_id = c.id
           and a.start_at > now() and a.status in ('booked', 'confirmed', 'arrived') order by a.start_at limit 1) next_at
      from mine join public.clients c on c.id = mine.cid
      where q = '' or lower(c.name) like '%' || q || '%'
         or (length(digits) = 4 and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 4) = digits)
         or (q like '#%' and c.number::text = ltrim(q, '#'))
    )
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', coalesce(nullif(p.name, ''), '—'), 'number', p.number,
      'phone', case when coalesce(p.phone, '') = '' then '' else '••' || right(regexp_replace(p.phone, '\D', '', 'g'), 4) end,
      'care', p.care, 'visits', p.n, 'lastAt', p.last_at, 'nextAt', p.next_at,
      'gapDays', case when p.n >= 2 then round(extract(epoch from (p.last_at - p.first_at)) / 86400.0 / (p.n - 1))::int end,
      'last', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('serviceId', l.service_id, 'name', l.name, 'minutes', coalesce(l.minutes, 0), 'cents', l.amount_cents)) order by l.sort), '[]')
                 from public.ticket_lines l where l.ticket_id = p.last_tid and l.staff_id = me and l.kind = 'service' and l.removed_at is null)
    ) order by coalesce(p.last_at, p.next_at) desc nulls last, p.name)
    from (select * from per order by coalesce(last_at, next_at) desc nulls last limit 300) p
  ), '[]'::jsonb);
end $function$;
revoke all on function public.my_clients(uuid, text) from public, anon;
grant execute on function public.my_clients(uuid, text) to authenticated;

-- Regulars on the Book steps: no full phone for techs any more (id + ••last 4; booking goes by id).
create or replace function public.my_regulars(p_salon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(r order by (r->>'visits')::int desc), '[]') from (
    select jsonb_build_object('id', c.id, 'name', c.name,
      'phone', case when coalesce(c.phone, '') = '' then '' else '••' || right(regexp_replace(c.phone, '\D', '', 'g'), 4) end,
      'visits', count(distinct t.id), 'last', max(t.paid_at),
      'service', (array_agg(l.name order by t.paid_at desc))[1], 'serviceId', (array_agg(l.service_id order by t.paid_at desc))[1]) r
    from public.ticket_lines l join public.tickets t on t.id = l.ticket_id join public.clients c on c.id = t.client_id
    where l.salon_id = p_salon and l.staff_id = public._me_in(p_salon) and l.kind = 'service' and l.removed_at is null and t.status = 'paid'
    group by c.id, c.name, c.phone order by count(distinct t.id) desc limit 12) z;
$$;

-- staff_book: p.clientId = one of MY clients (rebook / regulars); else a new client by phone as before.
create or replace function public.staff_book(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare sid uuid := (p->>'salonId')::uuid; me uuid := public._me_in(sid); s public.salons; cid uuid; cname text; mins int; svc jsonb;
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
  cname := coalesce(trim(p->>'name'), '');
  if coalesce(p->>'clientId', '') <> '' then
    cid := (p->>'clientId')::uuid;
    if not public._my_client(sid, cid, me) then return jsonb_build_object('ok', false, 'reason', 'client'); end if;
    select coalesce(nullif(name, ''), cname) into cname from public.clients where id = cid and salon_id = sid;
  elsif coalesce(p->>'phone', '') ~ '^\+1[0-9]{10}$' then
    insert into public.clients (salon_id, phone, name) values (sid, p->>'phone', cname)
    on conflict (salon_id, phone) do update set name = coalesce(nullif(public.clients.name, ''), excluded.name) returning id into cid;
  end if;
  starts := (day + make_interval(mins => st))::timestamp at time zone s.time_zone;
  insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status, source, created_by)
  values ((p->>'id')::uuid, sid, cid, cname, me, starts,
          (day + make_interval(mins => st + mins))::timestamp at time zone s.time_zone, svc, 'booked', 'staff_phone', me);
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (sid, public.my_person_id(), case when p ? 'rebook' then 'booking.tech_rebook' else 'booking.tech_book' end,
          jsonb_build_object('id', (p->>'id')::uuid, 'client', cname, 'when', starts,
                             'services', (select jsonb_agg(x->>'name') from jsonb_array_elements(svc) x)));
  return jsonb_build_object('ok', true);
end $function$;
