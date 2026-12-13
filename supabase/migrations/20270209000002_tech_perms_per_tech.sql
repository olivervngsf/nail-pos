-- Tech booking powers per tech (Oliver, Dec 13): on top of the "all techs" switches (role_perms.tech), the owner can give
-- one tech their own switches. Stored in salons.role_perms.techs = { "<membership id>": { "tech.cancel": true, … } },
-- only what differs from the all-techs column. A tech's own switch wins; else the column; else the default (on).

-- May the person signed in do this tech power in this salon? (their own switch first, then their role's)
create or replace function public._tech_may(p_salon uuid, p_perm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when m.role::text = 'tech'
                 then coalesce((s.role_perms->'techs'->(m.id::text)->>p_perm)::boolean, public._role_can(p_salon, 'tech', p_perm))
                 else public._role_can(p_salon, m.role::text, p_perm) end
      from public.memberships m join public.salons s on s.id = m.salon_id
     where m.id = public._me_in(p_salon)), false) $$;
revoke execute on function public._tech_may(uuid, text) from public, anon, authenticated;

create or replace function public.role_perms_save(p_salon uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; k text; v jsonb; clean jsonb := '{}'::jsonb; one jsonb; tid text; own jsonb := '{}'::jsonb; col boolean;
  keys text[] := array['ok.discount', 'ok.refund', 'ok.close', 'ok.client', 'ok.menu',
                       'set.salon', 'set.team', 'set.pay', 'set.clients', 'set.money', 'set.safety'];
  tkeys text[] := array['tech.book', 'tech.edit', 'tech.cancel'];
begin
  if not (public.is_owner(p_salon) or public._support_on(p_salon)) then
    raise exception 'Only the owner can change roles + permissions' using errcode = '42501';
  end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'bad permissions' using errcode = '22023'; end if;
  for r in select jsonb_object_keys(p) loop
    if r = 'techs' then continue; end if; -- after the columns (each tech is compared with the tech column)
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
  if p ? 'techs' then
    if jsonb_typeof(p->'techs') <> 'object' then raise exception 'bad permissions' using errcode = '22023'; end if;
    for tid in select jsonb_object_keys(p->'techs') loop
      if tid !~ '^[0-9a-f-]{36}$' or not exists (select 1 from public.memberships m
          where m.id = tid::uuid and m.salon_id = p_salon and m.role::text = 'tech') then
        raise exception 'Not a tech in this salon' using errcode = '22023';
      end if;
      one := '{}'::jsonb;
      for k, v in select * from jsonb_each(p->'techs'->tid) loop
        if not (k = any(tkeys)) then raise exception 'Unknown permission %', k using errcode = '22023'; end if;
        if jsonb_typeof(v) <> 'boolean' then raise exception 'Permission % must be on or off', k using errcode = '22023'; end if;
        col := coalesce((clean->'tech'->>k)::boolean, public._role_perm_default('tech', k));
        if v::text::boolean <> col then one := one || jsonb_build_object(k, v); end if;
      end loop;
      if one <> '{}'::jsonb then own := own || jsonb_build_object(tid, one); end if;
    end loop;
    if own <> '{}'::jsonb then clean := clean || jsonb_build_object('techs', own); end if;
  end if;
  update public.salons set role_perms = clean where id = p_salon;
  insert into public.audit_log (salon_id, action, detail) values (p_salon, 'roles.saved', jsonb_build_object('changed', clean));
  return clean;
end $$;
