-- Tech booking powers (Oliver, Dec 12): a nail tech books, changes and cancels their OWN bookings on their phone; once the
-- ticket is paid they can't touch it (the owner can still change or refund it from the desk). The owner decides which of
-- the three a tech may do in Settings → Roles (one switch each, for every tech in the salon):
--   tech.book   = book their own clients            (default on: worked like this before)
--   tech.edit   = change time / service of their own bookings  (default on)
--   tech.cancel = cancel their own bookings         (default on)
-- Stored in salons.role_perms under "tech" (only what differs from the defaults), checked here in the database.
-- Desk roles (owner / manager / front desk) are never limited by these; they work from the calendar (appt_save).

create or replace function public._role_perm_default(p_role text, p_perm text) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when p_perm like 'tech.%' then true
    when p_role = 'owner' then true
    when p_role = 'manager' then true
    when p_role = 'front_desk' then false
    else false end $$;

create or replace function public._role_can(p_salon uuid, p_role text, p_perm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_role = 'owner' then true
    when p_perm like 'tech.%' and p_role in ('manager', 'front_desk') then true
    when p_role = 'tech' and p_perm like 'tech.%' then
      coalesce((select (s.role_perms->'tech'->>p_perm)::boolean from public.salons s where s.id = p_salon), public._role_perm_default(p_role, p_perm))
    when p_role not in ('manager', 'front_desk') then false
    else coalesce((select (s.role_perms->p_role->>p_perm)::boolean from public.salons s where s.id = p_salon),
                  public._role_perm_default(p_role, p_perm)) end $$;
revoke execute on function public._role_can(uuid, text, text) from public, anon, authenticated;

-- May the person signed in do this tech power in this salon? (their own membership's role)
create function public._tech_may(p_salon uuid, p_perm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public._role_can(p_salon, m.role::text, p_perm) from public.memberships m where m.id = public._me_in(p_salon)), false) $$;
revoke execute on function public._tech_may(uuid, text) from public, anon, authenticated;

create or replace function public.role_perms_save(p_salon uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; k text; v jsonb; clean jsonb := '{}'::jsonb; one jsonb;
  keys text[] := array['ok.discount', 'ok.refund', 'ok.close', 'ok.client', 'ok.menu',
                       'set.salon', 'set.team', 'set.pay', 'set.clients', 'set.money', 'set.safety'];
  tkeys text[] := array['tech.book', 'tech.edit', 'tech.cancel'];
begin
  if not (public.is_owner(p_salon) or public._support_on(p_salon)) then
    raise exception 'Only the owner can change roles + permissions' using errcode = '42501';
  end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'bad permissions' using errcode = '22023'; end if;
  for r in select jsonb_object_keys(p) loop
    if r not in ('manager', 'front_desk', 'tech') then raise exception 'Unknown role %', r using errcode = '22023'; end if;
    one := '{}'::jsonb;
    for k, v in select * from jsonb_each(p->r) loop
      if r = 'tech' and not (k = any(tkeys)) then raise exception 'Unknown role tech for %', k using errcode = '22023'; end if;
      if r <> 'tech' and not (k = any(keys)) then raise exception 'Unknown permission %', k using errcode = '22023'; end if;
      if jsonb_typeof(v) <> 'boolean' then raise exception 'Permission % must be on or off', k using errcode = '22023'; end if;
      if r = 'front_desk' and k like 'set.%' then continue; end if; -- Settings stays owner + manager
      if v::text::boolean <> public._role_perm_default(r, k) then one := one || jsonb_build_object(k, v); end if;
    end loop;
    if one <> '{}'::jsonb then clean := clean || jsonb_build_object(r, one); end if;
  end loop;
  update public.salons set role_perms = clean where id = p_salon;
  insert into public.audit_log (salon_id, action, detail) values (p_salon, 'roles.saved', jsonb_build_object('changed', clean));
  return clean;
end $$;

-- Book my own client: same as before + the owner's tech.book switch.
create or replace function public.staff_book(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare sid uuid := (p->>'salonId')::uuid; me uuid := public._me_in(sid); s public.salons; cid uuid; mins int; svc jsonb;
  day date := (p->>'day')::date; st int := (p->>'start')::int;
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
  if coalesce(p->>'phone', '') ~ '^\+1[0-9]{10}$' then
    insert into public.clients (salon_id, phone, name) values (sid, p->>'phone', coalesce(trim(p->>'name'), ''))
    on conflict (salon_id, phone) do update set name = coalesce(nullif(public.clients.name, ''), excluded.name) returning id into cid;
  end if;
  insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status, source, created_by)
  values ((p->>'id')::uuid, sid, cid, coalesce(trim(p->>'name'), ''), me, (day + make_interval(mins => st))::timestamp at time zone s.time_zone,
          (day + make_interval(mins => st + mins))::timestamp at time zone s.time_zone, svc, 'booked', 'staff_phone', me);
  return jsonb_build_object('ok', true);
end $$;

-- Why a tech can't change this booking right now (null = they can). Paid ticket wins over everything.
create function public._tech_appt_lock(a public.appointments, p_perm text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._me_in(a.salon_id); ts text;
begin
  if a.id is null then return 'gone'; end if;
  if me is null or a.staff_id is distinct from me then return 'not_mine'; end if;
  select t.status into ts from public.tickets t where t.id = a.ticket_id;
  if ts is not null and ts <> 'open' then return 'paid'; end if;
  if a.status not in ('booked', 'confirmed') then return 'started'; end if;
  if not public._tech_may(a.salon_id, p_perm) then return 'off'; end if;
  return null;
end $$;
revoke execute on function public._tech_appt_lock(public.appointments, text) from public, anon, authenticated;

-- Change my own booking: new day + start, and optionally new services. p = { id, day, start, serviceIds? }
create function public.staff_appt_change(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.appointments; s public.salons; why text; mins int; svc jsonb; d date := (p->>'day')::date; st int := (p->>'start')::int;
  ns timestamptz; ne timestamptz;
begin
  select * into a from public.appointments where id = (p->>'id')::uuid;
  if a.id is not null then perform pg_advisory_xact_lock(hashtext('book:' || a.salon_id::text)); end if;
  select * into a from public.appointments where id = (p->>'id')::uuid for update;
  why := public._tech_appt_lock(a, 'tech.edit');
  if why = 'not_mine' then raise exception 'not allowed'; end if;
  if why is not null then return jsonb_build_object('ok', false, 'reason', why); end if;
  if d is null or st is null then raise exception 'day and start required'; end if;
  select * into s from public.salons where id = a.salon_id;
  if jsonb_typeof(p->'serviceIds') = 'array' and jsonb_array_length(p->'serviceIds') > 0 then
    select coalesce(sum(minutes), 0)::int, coalesce(jsonb_agg(jsonb_build_object('serviceId', id, 'name', name, 'minutes', minutes, 'cents', price_cents)), '[]')
      into mins, svc from public.services where salon_id = a.salon_id and archived_at is null
        and id in (select (x #>> '{}')::uuid from jsonb_array_elements(p->'serviceIds') x);
    if mins = 0 then return jsonb_build_object('ok', false, 'reason', 'bad'); end if;
  else
    mins := greatest(5, (extract(epoch from a.end_at - a.start_at) / 60)::int); svc := a.services;
  end if;
  if not exists (select 1 from public._free_starts_skip(a.salon_id, d, a.staff_id, mins, false, array[a.id]) f where f.start_min = st) then
    return jsonb_build_object('ok', false, 'reason', 'taken');
  end if;
  ns := (d + make_interval(mins => st))::timestamp at time zone s.time_zone;
  ne := (d + make_interval(mins => st + mins))::timestamp at time zone s.time_zone;
  update public.appointments set start_at = ns, end_at = ne, services = svc, updated_at = now() where id = a.id;
  if ns is distinct from a.start_at then  -- waiting reminders follow the new time (trigger _reminder_timing works it out)
    update public.reminders set send_at = ns where appointment_id = a.id and status = 'queued' and kind in ('day_before', 'two_hours');
  end if;
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (a.salon_id, public.my_person_id(), 'booking.tech_change', jsonb_build_object('id', a.id, 'client', a.client_name,
    'from', a.start_at, 'to', ns, 'services', (select string_agg(x->>'name', ' + ') from jsonb_array_elements(svc) x)));
  return jsonb_build_object('ok', true);
end $$;

-- Cancel my own booking.
create function public.staff_appt_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.appointments; why text;
begin
  select * into a from public.appointments where id = p_id for update;
  why := public._tech_appt_lock(a, 'tech.cancel');
  if why = 'not_mine' then raise exception 'not allowed'; end if;
  if why is not null then return jsonb_build_object('ok', false, 'reason', why); end if;
  update public.appointments set status = 'canceled', updated_at = now() where id = p_id;
  update public.reminders set status = 'skipped', error = 'booking canceled' where appointment_id = p_id and status = 'queued';
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (a.salon_id, public.my_person_id(), 'booking.tech_cancel', jsonb_build_object('id', a.id, 'client', a.client_name, 'when', a.start_at));
  return jsonb_build_object('ok', true);
end $$;

-- Free times for my booking, leaving out the booking being moved (so its own time shows as free).
drop function if exists public.my_slots(uuid, date, int);
create function public.my_slots(p_salon uuid, p_day date, p_minutes int, p_skip uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._me_in(p_salon);
begin
  if me is null then raise exception 'not allowed'; end if;
  return coalesce((select jsonb_agg(start_min order by start_min)
    from public._free_starts_skip(p_salon, p_day, me, p_minutes, false, case when p_skip is null then '{}'::uuid[] else array[p_skip] end)), '[]');
end $$;

revoke execute on function public.staff_appt_change(jsonb), public.staff_appt_cancel(uuid), public.my_slots(uuid, date, int, uuid) from public, anon;
grant execute on function public.staff_appt_change(jsonb), public.staff_appt_cancel(uuid), public.my_slots(uuid, date, int, uuid) to authenticated;
