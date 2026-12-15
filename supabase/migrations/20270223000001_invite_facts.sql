-- Onboarding part 1 (Dec 15): the invite carries the facts we already know from the call,
-- so the owner never types them again.
-- 1. admin_create_salon takes optional salon facts (salon phone, address) and saves them on the salon row.
-- 2. get_invite also returns the invited person's phone, only while the invite is still open
--    (the link is texted to that same phone; used / expired invites keep showing last 4 only).
-- 3. setup_prefill(salon) = what setup step 1 starts with (owner / manager of that salon).

drop function if exists public.admin_create_salon(text, text, text, text, text);
create function public.admin_create_salon(p_salon text, p_state text, p_owner text, p_phone text, p_email text default null, p_facts jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := gen_random_uuid(); mid uuid := gen_random_uuid(); c text := public._invite_code();
  sp text := nullif(trim(coalesce(p_facts->>'phone', '')), '');
  ad text := nullif(trim(coalesce(p_facts->>'address', '')), '');
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  if coalesce(trim(p_salon), '') = '' or coalesce(trim(p_owner), '') = '' then raise exception 'name required'; end if;
  if p_phone !~ '^\+1[0-9]{10}$' then raise exception 'phone like +14085550110'; end if;
  if sp is not null and sp !~ '^\+1[0-9]{10}$' then raise exception 'salon phone like +14085550110'; end if;
  if length(coalesce(ad, '')) > 200 then raise exception 'address too long'; end if;
  insert into public.salons (id, name, state, phone, address)
    values (sid, trim(p_salon), coalesce(nullif(p_state, ''), 'CA'), sp, ad);
  insert into public.memberships (id, salon_id, display_name, phone, email, role)
    values (mid, sid, trim(p_owner), p_phone, nullif(lower(trim(coalesce(p_email, ''))), ''), 'owner');
  insert into public.invites (code, salon_id, membership_id, created_by) values (c, sid, mid, (select auth.uid()));
  insert into public.audit_log (salon_id, action, detail) values (sid, 'salon.created', jsonb_build_object('by', 'platform', 'admin', (select auth.uid())));
  return jsonb_build_object('salon_id', sid, 'code', c);
end $$;
revoke execute on function public.admin_create_salon(text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.admin_create_salon(text, text, text, text, text, jsonb) to authenticated;

drop function if exists public.get_invite(text);
create function public.get_invite(p_code text)
returns table (salon_name text, display_name text, role public.member_role, owner_name text, phone_last4 text, status text, phone text)
language sql stable security definer set search_path = '' as $$
  select x.salon_name, x.display_name, x.role, x.owner_name, x.phone_last4, x.status,
    case when x.status = 'open' then x.full_phone end
  from (
    select s.name as salon_name, m.display_name, m.role,
      (select o.display_name from public.memberships o where o.salon_id = s.id and o.role = 'owner' order by o.created_at limit 1) as owner_name,
      right(m.phone, 4) as phone_last4, m.phone as full_phone,
      case when i.used_at is not null or m.person_id is not null then 'used' when i.expires_at < now() then 'expired' else 'open' end as status
    from public.invites i join public.memberships m on m.id = i.membership_id join public.salons s on s.id = i.salon_id
    where i.code = upper(replace(trim(p_code), '-', '')) and m.archived_at is null
  ) x;
$$;
revoke execute on function public.get_invite(text) from public;
grant execute on function public.get_invite(text) to anon, authenticated;

create function public.setup_prefill(p_salon uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.is_admin(p_salon) then (
    select jsonb_build_object('name', s.name, 'phone', s.phone, 'address', s.address, 'state', s.state,
      'owner_name', o.display_name, 'owner_phone', o.phone, 'owner_email', o.email)
    from public.salons s
    left join lateral (select m.display_name, m.phone, m.email from public.memberships m
      where m.salon_id = s.id and m.role = 'owner' and m.archived_at is null order by m.created_at limit 1) o on true
    where s.id = p_salon) end;
$$;
revoke execute on function public.setup_prefill(uuid) from public, anon;
grant execute on function public.setup_prefill(uuid) to authenticated;
