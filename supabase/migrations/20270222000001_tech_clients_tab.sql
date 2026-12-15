-- Tech phone (Oliver, Dec 15):
-- 1. Clients tab hidden for techs by default; the owner turns it on in Settings → Roles ("tech.clients", per tech too).
--    Booking still picks from the tech's own clients (my_clients stays callable); only the tab is switched.
-- 2. Earnings rows carry the ticket id so a tap opens the paid ticket, view only (tech_ticket is read-only once paid).

create or replace function public._role_perm_default(p_role text, p_perm text) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when p_perm = 'tech.clients' then false
    when p_perm like 'tech.%' then true
    when p_role = 'owner' then true
    when p_role = 'manager' then true
    when p_role = 'front_desk' then false
    else false end $$;

create or replace function public.role_perms_save(p_salon uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text; k text; v jsonb; clean jsonb := '{}'::jsonb; one jsonb; tid text; own jsonb := '{}'::jsonb; col boolean;
  keys text[] := array['ok.discount', 'ok.refund', 'ok.close', 'ok.client', 'ok.menu',
                       'set.salon', 'set.team', 'set.pay', 'set.clients', 'set.money', 'set.safety'];
  tkeys text[] := array['tech.book', 'tech.edit', 'tech.cancel', 'tech.clients'];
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

create or replace function public._payout_lines(p_salon uuid, p_from date, p_to date, p_only uuid)
returns table (membership_id uuid, lines jsonb)
language sql stable set search_path = '' as $$
  with b as (select public._day_lo(p_salon, p_from) lo, public._day_lo(p_salon, p_to + 1) hi),
  l as (
    select l.staff_id, t.id tid, t.number, t.paid_at,
      string_agg(l.name, ' + ' order by l.sort) filter (where l.kind = 'service') svc,
      coalesce(sum(l.amount_cents) filter (where l.kind = 'service'), 0)::bigint svc_cents,
      coalesce(sum(l.amount_cents) filter (where l.kind = 'tip' and l.name = 'Card tip'), 0)::bigint tip_card,
      coalesce(sum(l.amount_cents) filter (where l.kind = 'tip' and l.name <> 'Card tip'), 0)::bigint tip_cash
    from public.ticket_lines l join public.tickets t on t.id = l.ticket_id, b
    where t.salon_id = p_salon and t.status = 'paid' and t.paid_at >= b.lo and t.paid_at < b.hi
      and l.kind in ('service', 'tip') and l.removed_at is null and l.staff_id is not null
      and (p_only is null or l.staff_id = p_only)
    group by l.staff_id, t.id, t.number, t.paid_at)
  select staff_id, jsonb_agg(jsonb_build_object('id', tid, 'number', number, 'at', paid_at, 'services', coalesce(svc, ''),
    'services_cents', svc_cents, 'tip_card_cents', tip_card, 'tip_cash_cents', tip_cash) order by paid_at)
  from l group by staff_id $$;
