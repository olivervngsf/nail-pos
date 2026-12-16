-- Onboarding part 5 (Dec 16): Founder Admin fills the salon in before the owner opens the invite.
-- Elang adds hours, the menu (read from the salon's website) and the team on the admin salon page;
-- the owner's 3-step setup starts from those rows and only checks them.
--
-- 1. _setup_facts(salon)        = salon + owner facts, hours, active services, team (no owner). Internal.
-- 2. setup_prefill(salon)       = the same for the salon's owner / manager (setup wizard).
-- 3. admin_setup_get(salon)     = the same for platform admins + setup_step + owner_joined.
-- 4. admin_prefill_setup(salon, p) = platform admin saves hours / services / staff while the owner
--    has not joined and setup isn't finished. No invites are made here: the owner's setup makes
--    them (and texts them) once the owner finishes the Team step.

create or replace function public._setup_facts(p_salon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', s.name, 'phone', s.phone, 'address', s.address, 'state', s.state,
    'owner_name', o.display_name, 'owner_phone', o.phone, 'owner_email', o.email,
    'hours', (select jsonb_agg(jsonb_build_object('on', h.is_open, 'open', to_char(h.opens, 'HH24:MI'), 'close', to_char(h.closes, 'HH24:MI')) order by h.weekday)
              from public.salon_hours h where h.salon_id = s.id),
    'services', (select jsonb_agg(jsonb_build_object('id', v.id, 'cat', v.category, 'name', v.name, 'minutes', v.minutes,
                   'priceCents', v.price_cents, 'priceFrom', v.price_from) order by v.sort, v.name)
                 from public.services v where v.salon_id = s.id and v.archived_at is null),
    'staff', (select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name, 'phone', m.phone, 'role', m.role,
                'payType', m.pay_type, 'commissionPct', m.commission_pct, 'hourlyCents', m.hourly_cents, 'joined', m.person_id is not null)
                order by m.created_at)
              from public.memberships m where m.salon_id = s.id and m.archived_at is null and m.role <> 'owner'))
  from public.salons s
  left join lateral (select m.display_name, m.phone, m.email from public.memberships m
    where m.salon_id = s.id and m.role = 'owner' and m.archived_at is null order by m.created_at limit 1) o on true
  where s.id = p_salon;
$$;
revoke execute on function public._setup_facts(uuid) from public, anon, authenticated;

create or replace function public.setup_prefill(p_salon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.is_admin(p_salon) then public._setup_facts(p_salon) end;
$$;
revoke execute on function public.setup_prefill(uuid) from public, anon;
grant execute on function public.setup_prefill(uuid) to authenticated;

create or replace function public.admin_setup_get(p_salon uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  return public._setup_facts(p_salon) || jsonb_build_object(
    'setup_step', (select setup_step from public.salons where id = p_salon),
    'owner_joined', exists (select 1 from public.memberships where salon_id = p_salon and role = 'owner' and person_id is not null));
end $$;
revoke execute on function public.admin_setup_get(uuid) from public, anon;
grant execute on function public.admin_setup_get(uuid) to authenticated;

create or replace function public.admin_prefill_setup(p_salon uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  h jsonb; sv jsonb; st jsonb; i int := 0; sid uuid; other uuid;
  keep_services uuid[] := '{}'; keep_staff uuid[] := '{}';
  n_services int := 0; n_staff int := 0;
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.salons where id = p_salon) then raise exception 'salon not found'; end if;
  if exists (select 1 from public.salons where id = p_salon and setup_step >= 9) then
    raise exception 'setup is finished: the owner changes it in Settings';
  end if;
  if exists (select 1 from public.memberships where salon_id = p_salon and role = 'owner' and person_id is not null) then
    raise exception 'the owner already joined: they finish setup now';
  end if;

  if jsonb_typeof(p->'hours') = 'array' then
    if jsonb_array_length(p->'hours') <> 7 then raise exception 'hours need 7 days'; end if;
    for h in select * from jsonb_array_elements(p->'hours') loop
      insert into public.salon_hours (salon_id, weekday, is_open, opens, closes)
      values (p_salon, i, (h->>'on')::boolean,
              case when (h->>'on')::boolean then (h->>'open')::time end, case when (h->>'on')::boolean then (h->>'close')::time end)
      on conflict (salon_id, weekday) do update set is_open = excluded.is_open, opens = excluded.opens, closes = excluded.closes;
      i := i + 1;
    end loop;
  end if;

  if jsonb_typeof(p->'services') = 'array' then
    if jsonb_array_length(p->'services') > 300 then raise exception 'too many services'; end if;
    i := 0;
    for sv in select * from jsonb_array_elements(p->'services') loop
      i := i + 1;
      continue when coalesce(trim(sv->>'name'), '') = '' or coalesce((sv->>'minutes')::int, 0) <= 0;
      sid := coalesce(nullif(sv->>'id', '')::uuid, gen_random_uuid());
      insert into public.services (id, salon_id, category, name, minutes, price_cents, price_from, sort)
      values (sid, p_salon, left(coalesce(sv->>'cat', ''), 60), left(trim(sv->>'name'), 120), least((sv->>'minutes')::int, 600),
              greatest(0, least(coalesce((sv->>'priceCents')::int, 0), 1000000)), coalesce((sv->>'priceFrom')::boolean, false), i)
      on conflict (id) do update set category = excluded.category, name = excluded.name, minutes = excluded.minutes,
        price_cents = excluded.price_cents, price_from = excluded.price_from, sort = excluded.sort, archived_at = null
      where public.services.salon_id = p_salon;
      keep_services := keep_services || sid;
      n_services := n_services + 1;
    end loop;
    update public.services set archived_at = now() where salon_id = p_salon and archived_at is null and not (id = any (keep_services));
  end if;

  if jsonb_typeof(p->'staff') = 'array' then
    if jsonb_array_length(p->'staff') > 60 then raise exception 'too many people'; end if;
    for st in select * from jsonb_array_elements(p->'staff') loop
      continue when coalesce(st->>'role', '') = 'owner' or coalesce(trim(st->>'name'), '') = '';
      if coalesce(st->>'phone', '') !~ '^\+1[0-9]{10}$' then raise exception 'phone like +14085550110'; end if;
      sid := coalesce(nullif(st->>'id', '')::uuid, gen_random_uuid());
      -- Same phone already on the salon (even a removed row): bring that member back instead of a second one.
      select id into other from public.memberships where salon_id = p_salon and phone = st->>'phone' and id <> sid;
      if other is not null then
        update public.memberships set archived_at = null, display_name = left(trim(st->>'name'), 80), role = (st->>'role')::public.member_role
        where id = other and person_id is null and role <> 'owner';
        keep_staff := keep_staff || other; n_staff := n_staff + 1;
        continue;
      end if;
      insert into public.memberships (id, salon_id, display_name, phone, role, pay_type, commission_pct, hourly_cents)
      values (sid, p_salon, left(trim(st->>'name'), 80), st->>'phone', (st->>'role')::public.member_role,
              nullif(st->>'payType', '')::public.pay_type, (st->>'commissionPct')::numeric, (st->>'hourlyCents')::int)
      on conflict (id) do update set display_name = excluded.display_name, phone = excluded.phone, role = excluded.role,
        pay_type = excluded.pay_type, commission_pct = excluded.commission_pct, hourly_cents = excluded.hourly_cents, archived_at = null
      where public.memberships.salon_id = p_salon and public.memberships.role <> 'owner';
      keep_staff := keep_staff || sid;
      n_staff := n_staff + 1;
    end loop;
    update public.memberships set archived_at = now()
    where salon_id = p_salon and archived_at is null and role <> 'owner' and person_id is null and not (id = any (keep_staff));
  end if;

  insert into public.audit_log (salon_id, action, detail)
  values (p_salon, 'setup.prefilled', jsonb_build_object('by', 'platform', 'admin', (select auth.uid()),
    'services', n_services, 'staff', n_staff, 'hours', jsonb_typeof(p->'hours') = 'array'));
  return public.admin_setup_get(p_salon);
end $$;
revoke execute on function public.admin_prefill_setup(uuid, jsonb) from public, anon;
grant execute on function public.admin_prefill_setup(uuid, jsonb) to authenticated;
