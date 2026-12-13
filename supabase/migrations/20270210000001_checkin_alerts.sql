-- Check-in alerts (Dec 13, Oliver; meeting Dec 12: in the app first, texts later as a paid upgrade).
-- When the desk taps "Client is here" or a client checks in at the kiosk, the booking's arrived_at is set. A trigger then
-- tells the tech it is booked with ("Your client checked in"), plus anyone who asked for "Any client checked in".
-- One row per person per booking in staff_alerts (server only). Phones and desk screens poll my_alerts() and show it;
-- the calendar + Live board read checkin_alerts_day() to show "Kim was told · seen".
--
-- Who gets what (three layers, later wins):
--   1. defaults per role (_checkin_default): everyone gets "their client"; front desk also gets "any client".
--   2. the salon's choice per role (salons.checkin_alerts.roles, owner/manager in Settings → Notifications).
--   3. each person's own choice (memberships.alert_prefs, Settings → My alerts / tech Me tab).
-- Texting the tech is shown to the owner as a paid option that is NOT on yet (salons.checkin_alerts.sms = 'off'|'want').
-- No text is ever sent from here.
alter table public.salons add column if not exists checkin_alerts jsonb not null default '{}';
alter table public.memberships add column if not exists alert_prefs jsonb not null default '{}';

create table if not exists public.staff_alerts (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons(id),
  membership_id uuid not null references public.memberships(id),
  appt_id uuid not null references public.appointments(id) on delete cascade,
  kind text not null check (kind in ('checkin_mine', 'checkin_any')),
  tech_id uuid references public.memberships(id),
  client_name text not null default '',
  services text not null default '',
  start_at timestamptz,
  at timestamptz not null default now(),
  seen_at timestamptz,
  unique (appt_id, membership_id)
);
alter table public.staff_alerts enable row level security; -- no policies: RPCs only
create index if not exists staff_alerts_member on public.staff_alerts (membership_id, at desc);
create index if not exists staff_alerts_salon on public.staff_alerts (salon_id, at desc);

-- Layer 1: defaults per role. mine = "your client checked in", any = "any client checked in".
create or replace function public._checkin_default(p_role text) returns jsonb
language sql immutable set search_path = public as $$
  select case when p_role = 'front_desk' then '{"mine": true, "any": true}'::jsonb else '{"mine": true, "any": false}'::jsonb end
$$;

-- Layers 1 + 2 + 3 for one person: {mine, any, sound, buzz}.
create or replace function public._checkin_prefs(p_membership uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select '{"sound": true, "buzz": true}'::jsonb || public._checkin_default(m.role::text)
         || coalesce(s.checkin_alerts->'roles'->(m.role::text), '{}'::jsonb)
         || coalesce(m.alert_prefs, '{}'::jsonb)
    from public.memberships m join public.salons s on s.id = m.salon_id
   where m.id = p_membership
$$;

-- The trigger: a booking just got checked in (or a checked-in client moved to another tech).
create or replace function public._checkin_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; what text; m record;
begin
  if new.arrived_at is null or new.status not in ('booked', 'confirmed') or new.ticket_id is not null then return new; end if;
  if tg_op = 'UPDATE' and old.arrived_at is not null and old.staff_id is not distinct from new.staff_id then return new; end if;
  if new.arrived_at < now() - interval '6 hours' then return new; end if; -- old data loaded later: no alert
  select coalesce(nullif(c.name, ''), nullif(new.client_name, ''), '') into who from (select 1) x left join public.clients c on c.id = new.client_id;
  select coalesce(string_agg(e->>'name', ' + '), '') into what from jsonb_array_elements(coalesce(new.services, '[]'::jsonb)) e;
  for m in
    select mm.id, case when mm.id = new.staff_id then 'checkin_mine' else 'checkin_any' end as kind
      from public.memberships mm
     where mm.salon_id = new.salon_id and mm.archived_at is null
       and ((mm.id = new.staff_id and coalesce((public._checkin_prefs(mm.id)->>'mine')::boolean, true))
         or (mm.id is distinct from new.staff_id and coalesce((public._checkin_prefs(mm.id)->>'any')::boolean, false)))
  loop
    insert into public.staff_alerts (salon_id, membership_id, appt_id, kind, tech_id, client_name, services, start_at)
    values (new.salon_id, m.id, new.id, m.kind, new.staff_id, who, what, new.start_at)
    on conflict (appt_id, membership_id) do update
      set kind = excluded.kind, tech_id = excluded.tech_id, at = now(), seen_at = null;
  end loop;
  return new;
end $$;
drop trigger if exists checkin_alert on public.appointments;
create trigger checkin_alert after insert or update of arrived_at, staff_id on public.appointments
  for each row execute function public._checkin_alert();

-- My alerts (any of my salons), last 12 hours, newest first. Device logins have no person = nothing.
create or replace function public.my_alerts()
returns table (id uuid, salon_id uuid, appt_id uuid, kind text, tech_name text, client_name text, services text,
               start_at timestamptz, at timestamptz, seen_at timestamptz, sound boolean, buzz boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.salon_id, a.appt_id, a.kind, coalesce(t.display_name, ''), a.client_name, a.services, a.start_at, a.at, a.seen_at,
         coalesce((public._checkin_prefs(m.id)->>'sound')::boolean, true), coalesce((public._checkin_prefs(m.id)->>'buzz')::boolean, true)
    from public.staff_alerts a
    join public.memberships m on m.id = a.membership_id
    left join public.memberships t on t.id = a.tech_id
    join public.appointments ap on ap.id = a.appt_id
   where m.person_id = public.my_person_id() and m.archived_at is null
     and a.at > now() - interval '12 hours'
     and ap.status in ('booked', 'confirmed', 'arrived')
   order by a.at desc
   limit 30
$$;

-- "Got it": mark my alerts seen (only mine).
create or replace function public.my_alerts_seen(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.staff_alerts a set seen_at = now()
    from public.memberships m
   where a.id = any(p_ids) and a.seen_at is null and m.id = a.membership_id and m.person_id = public.my_person_id();
  get diagnostics n = row_count;
  return n;
end $$;

-- My own choices (Settings → My alerts): what the salon set for my role + my overrides.
create or replace function public.my_alert_prefs_get(p_salon uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m record;
begin
  select id, role, alert_prefs into m from public.memberships
   where salon_id = p_salon and person_id = public.my_person_id() and archived_at is null;
  if m.id is null then raise exception 'not a member'; end if;
  return jsonb_build_object('role', m.role, 'mine', coalesce(m.alert_prefs, '{}'::jsonb),
    'salon', '{"sound": true, "buzz": true}'::jsonb || public._checkin_default(m.role::text) || coalesce((select checkin_alerts->'roles'->(m.role::text) from public.salons where id = p_salon), '{}'::jsonb),
    'sms', coalesce((select checkin_alerts->>'sms' from public.salons where id = p_salon), 'off'));
end $$;

create or replace function public.my_alert_prefs_save(p_salon uuid, p_prefs jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare clean jsonb := '{}'::jsonb; k text;
begin
  if jsonb_typeof(p_prefs) <> 'object' then raise exception 'bad prefs'; end if;
  foreach k in array array['mine', 'any', 'sound', 'buzz'] loop
    if jsonb_typeof(p_prefs->k) = 'boolean' then clean := clean || jsonb_build_object(k, p_prefs->k); end if;
  end loop;
  update public.memberships set alert_prefs = clean
   where salon_id = p_salon and person_id = public.my_person_id() and archived_at is null;
  if not found then raise exception 'not a member'; end if;
end $$;

-- Salon choice per role + the texting pick (owner/manager, Settings → Notifications).
create or replace function public.checkin_settings_get(p_salon uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin(p_salon) then raise exception 'owner or manager only'; end if;
  return coalesce((select checkin_alerts from public.salons where id = p_salon), '{}'::jsonb);
end $$;

create or replace function public.checkin_settings_save(p_salon uuid, p_settings jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare roles jsonb := '{}'::jsonb; r text; k text; one jsonb;
begin
  if not public.is_admin(p_salon) then raise exception 'owner or manager only'; end if;
  if jsonb_typeof(p_settings) <> 'object' then raise exception 'bad settings'; end if;
  foreach r in array array['owner', 'manager', 'front_desk', 'tech'] loop
    one := '{}'::jsonb;
    foreach k in array array['mine', 'any'] loop
      if jsonb_typeof(p_settings->'roles'->r->k) = 'boolean' then one := one || jsonb_build_object(k, p_settings->'roles'->r->k); end if;
    end loop;
    if one <> '{}'::jsonb then roles := roles || jsonb_build_object(r, one); end if;
  end loop;
  update public.salons set checkin_alerts = jsonb_build_object('roles', roles,
    'sms', case when p_settings->>'sms' = 'want' then 'want' else 'off' end) where id = p_salon;
  insert into public.audit_log (salon_id, person_id, action, detail) values (p_salon, public.my_person_id(), 'checkin.saved',
    jsonb_build_object('sms', case when p_settings->>'sms' = 'want' then 'want' else 'off' end));
end $$;

-- Calendar + Live board: who was told about which booking, and when they saw it (desk roles).
create or replace function public.checkin_alerts_day(p_salon uuid, p_from timestamptz, p_to timestamptz)
returns table (appt_id uuid, membership_id uuid, name text, kind text, at timestamptz, seen_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public._is_desk(p_salon) then raise exception 'desk only'; end if;
  if p_to <= p_from or p_to - p_from > interval '2 days' then raise exception 'pick up to 2 days'; end if;
  return query
  select a.appt_id, a.membership_id, m.display_name, a.kind, a.at, a.seen_at
    from public.staff_alerts a join public.memberships m on m.id = a.membership_id
   where a.salon_id = p_salon and a.at >= p_from and a.at < p_to
   order by a.at;
end $$;

revoke all on function public._checkin_default(text), public._checkin_prefs(uuid), public._checkin_alert() from public, anon, authenticated;
revoke all on function public.my_alerts(), public.my_alerts_seen(uuid[]), public.my_alert_prefs_get(uuid), public.my_alert_prefs_save(uuid, jsonb),
  public.checkin_settings_get(uuid), public.checkin_settings_save(uuid, jsonb), public.checkin_alerts_day(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.my_alerts(), public.my_alerts_seen(uuid[]), public.my_alert_prefs_get(uuid), public.my_alert_prefs_save(uuid, jsonb),
  public.checkin_settings_get(uuid), public.checkin_settings_save(uuid, jsonb), public.checkin_alerts_day(uuid, timestamptz, timestamptz) to authenticated;
