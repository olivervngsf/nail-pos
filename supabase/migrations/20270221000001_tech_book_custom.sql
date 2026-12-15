-- Tech phone 6 (Dec 14, Oliver): the tech's New booking panel = the desk's panel. Techs may add a custom service
-- (this booking only, never saved to the menu) and a note. Booked from + Repeat stay desk-only.
-- staff_book now takes:
--   custom: [{ name, minutes, cents }]  up to 5; name 2+ letters (_tech_name_ok), 5..480 min, $0..$1,000
--   note:   text, up to 500 letters
-- A booking may be custom-only (no menu service). Everything else is unchanged from 20270219000001_my_clients.
create or replace function public.staff_book(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare sid uuid := (p->>'salonId')::uuid; me uuid := public._me_in(sid); s public.salons; cid uuid; cname text; mins int; svc jsonb;
  cx jsonb := coalesce(p->'custom', '[]'); cmins int := 0; csvc jsonb := '[]'; x jsonb; nm text; m int; c bigint;
  note text := left(coalesce(trim(p->>'note'), ''), 500);
  day date := (p->>'day')::date; st int := (p->>'start')::int; starts timestamptz;
begin
  if me is null then raise exception 'not allowed'; end if;
  if exists (select 1 from public.appointments where id = (p->>'id')::uuid) then return jsonb_build_object('ok', true, 'repeat', true); end if;
  if not public._tech_may(sid, 'tech.book') then return jsonb_build_object('ok', false, 'reason', 'off'); end if;
  if jsonb_typeof(cx) <> 'array' or jsonb_array_length(cx) > 5 then return jsonb_build_object('ok', false, 'reason', 'bad'); end if;
  for x in select * from jsonb_array_elements(cx) loop
    nm := trim(coalesce(x->>'name', ''));
    m := coalesce((x->>'minutes')::int, 0); c := coalesce((x->>'cents')::bigint, -1);
    if length(nm) > 60 or not public._tech_name_ok(nm) or m < 5 or m > 480 or c < 0 or c > 100000 then
      return jsonb_build_object('ok', false, 'reason', 'custom');
    end if;
    cmins := cmins + m;
    csvc := csvc || jsonb_build_array(jsonb_build_object('name', nm, 'minutes', m, 'cents', c, 'custom', true));
  end loop;
  select * into s from public.salons where id = sid;
  perform pg_advisory_xact_lock(hashtext('book:' || sid::text));
  select coalesce(sum(minutes), 0)::int, coalesce(jsonb_agg(jsonb_build_object('serviceId', id, 'name', name, 'minutes', minutes, 'cents', price_cents)), '[]')
    into mins, svc from public.services where salon_id = sid and archived_at is null
      and id in (select (y #>> '{}')::uuid from jsonb_array_elements(coalesce(p->'serviceIds', '[]')) y);
  mins := mins + cmins; svc := svc || csvc;
  if mins = 0 or mins > 720 then return jsonb_build_object('ok', false, 'reason', 'bad'); end if;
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
  insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status, source, note, created_by)
  values ((p->>'id')::uuid, sid, cid, cname, me, starts,
          (day + make_interval(mins => st + mins))::timestamp at time zone s.time_zone, svc, 'booked', 'staff_phone', note, me);
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (sid, public.my_person_id(), case when p ? 'rebook' then 'booking.tech_rebook' else 'booking.tech_book' end,
          jsonb_build_object('id', (p->>'id')::uuid, 'client', cname, 'when', starts,
                             'services', (select jsonb_agg(z->>'name') from jsonb_array_elements(svc) z)));
  return jsonb_build_object('ok', true);
end $function$;
