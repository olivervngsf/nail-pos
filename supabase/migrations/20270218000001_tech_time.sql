-- Tech phone 2/5 · Trust + time (Dec 14, Oliver: "more services = more time"; "how can I update times if I need";
-- a custom line named "1" for $3 landed on ticket #5363).
-- 1. A service the tech adds on the phone makes their booking on this ticket longer by its minutes; removing it takes
--    the minutes off again (never ends before now, never shorter than 15 min). Nobody else's booking moves.
-- 2. tech_set_end: the tech nudges their own booking's end (−15 / +15). Same rules as their booking powers (own
--    booking, Roles → tech.edit, not paid), never before now, at most 8h long. Returns the next client so the phone
--    can warn "runs into Mai at 3:00" (we never move the next booking). Logged booking.tech_time.
-- 3. Custom service name needs 2+ letters (no more "1").
-- 4. tech_ticket also returns each line's minutes / when added / added by phone, plus my booking's start + end and
--    my next client, so the phone can show "Ends ~2:45 PM · Next: Mai at 3:00" and "Added by you · 2:41 PM".

-- Stretch or shrink the tech's own booking on this ticket. delta in minutes (+ = longer).
create or replace function public._tech_stretch(p_ticket uuid, p_staff uuid, p_delta integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_delta, 0) = 0 or p_staff is null then return; end if;
  update public.appointments a
     set end_at = greatest(a.end_at + make_interval(mins => p_delta),
                           a.start_at + interval '15 minutes',
                           case when p_delta < 0 then date_trunc('minute', now()) else a.start_at end),
         updated_at = now()
   where a.ticket_id = p_ticket and a.staff_id = p_staff
     and a.status not in ('canceled', 'no_show', 'walked_out', 'blocked');
end $$;
revoke all on function public._tech_stretch(uuid, uuid, integer) from public, anon, authenticated;

create or replace function public._tech_name_ok(p_name text) returns boolean
language sql immutable set search_path = '' as $$
  select length(regexp_replace(coalesce(p_name, ''), '[^[:alpha:]]', '', 'g')) >= 2 $$;

create or replace function public.tech_add_service(p_ticket uuid, p_line uuid, p_service uuid)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare t public.tickets; mid uuid; sv public.services; n int; added int;
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or not public.is_member(t.salon_id) then raise exception 'not allowed'; end if;
  perform public._tech_ticket_open(t);
  select m.id into mid from public.memberships m where m.salon_id = t.salon_id and m.person_id = public.my_person_id() and m.archived_at is null;
  select * into sv from public.services where id = p_service and salon_id = t.salon_id and archived_at is null;
  if mid is null or sv.id is null then raise exception 'not allowed'; end if;
  select coalesce(max(sort), 0) + 1 into n from public.ticket_lines where ticket_id = t.id;
  insert into public.ticket_lines (id, salon_id, ticket_id, kind, service_id, staff_id, name, minutes, amount_cents, price_from, sort, source, added_at)
  values (p_line, t.salon_id, t.id, 'service', sv.id, mid, sv.name, sv.minutes, sv.price_cents, sv.price_from, n, 'phone', now())
  on conflict (id) do nothing;
  get diagnostics added = row_count;
  if added > 0 then
    insert into public.audit_log (salon_id, person_id, action, detail)
    values (t.salon_id, public.my_person_id(), 'ticket.tech_added',
            jsonb_build_object('ticket', t.id, 'number', t.number, 'service', sv.name, 'cents', sv.price_cents, 'from_price', sv.price_from, 'minutes', sv.minutes));
    perform public._tech_stretch(t.id, mid, sv.minutes);
  end if;
  update public.tickets set subtotal_cents = (select coalesce(sum(amount_cents), 0) from public.ticket_lines where ticket_id = t.id and kind = 'service' and removed_at is null),
    updated_at = now() where id = t.id;
  return jsonb_build_object('ok', true);
end $function$;

create or replace function public.tech_add_custom(p_ticket uuid, p_line uuid, p_name text, p_cents bigint, p_minutes integer default 15)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare t public.tickets; mid uuid; n int; nm text := btrim(coalesce(p_name, '')); added int;
begin
  if length(nm) > 60 or not public._tech_name_ok(nm) then raise exception 'name: 2 or more letters'; end if;
  if p_cents is null or p_cents < 0 or p_cents > 100000 then raise exception 'price: $0 to $1,000'; end if;
  if p_minutes is null or p_minutes < 0 or p_minutes > 480 then raise exception 'minutes: 0 to 480'; end if;
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or not public.is_member(t.salon_id) then raise exception 'not allowed'; end if;
  perform public._tech_ticket_open(t);
  select m.id into mid from public.memberships m where m.salon_id = t.salon_id and m.person_id = public.my_person_id() and m.archived_at is null;
  if mid is null then raise exception 'not allowed'; end if;
  select coalesce(max(sort), 0) + 1 into n from public.ticket_lines where ticket_id = t.id;
  insert into public.ticket_lines (id, salon_id, ticket_id, kind, service_id, staff_id, name, minutes, amount_cents, price_from, sort, source, added_at)
  values (p_line, t.salon_id, t.id, 'service', null, mid, nm, p_minutes, p_cents, false, n, 'phone', now())
  on conflict (id) do nothing;
  get diagnostics added = row_count;
  if added > 0 then
    insert into public.audit_log (salon_id, person_id, action, detail)
    values (t.salon_id, public.my_person_id(), 'ticket.tech_added',
            jsonb_build_object('ticket', t.id, 'number', t.number, 'service', nm, 'cents', p_cents, 'custom', true, 'minutes', p_minutes));
    perform public._tech_stretch(t.id, mid, p_minutes);
  end if;
  update public.tickets set subtotal_cents = (select coalesce(sum(amount_cents), 0) from public.ticket_lines where ticket_id = t.id and kind = 'service' and removed_at is null),
    updated_at = now() where id = t.id;
  return jsonb_build_object('ok', true);
end $function$;

create or replace function public.tech_remove_line(p_ticket uuid, p_line uuid)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare t public.tickets; mid uuid; l public.ticket_lines;
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or not public.is_member(t.salon_id) then raise exception 'not allowed'; end if;
  perform public._tech_ticket_open(t);
  select m.id into mid from public.memberships m where m.salon_id = t.salon_id and m.person_id = public.my_person_id() and m.archived_at is null;
  perform set_config('app.tech_remove', 'on', true);
  update public.ticket_lines set removed_at = now() where id = p_line and ticket_id = t.id and staff_id = mid and kind = 'service' and removed_at is null
  returning * into l;
  perform set_config('app.tech_remove', '', true);
  if l.id is not null then
    insert into public.audit_log (salon_id, person_id, action, detail)
    values (t.salon_id, public.my_person_id(), 'ticket.tech_removed',
            jsonb_build_object('ticket', t.id, 'number', t.number, 'service', l.name, 'cents', l.amount_cents, 'minutes', l.minutes));
    perform public._tech_stretch(t.id, mid, -coalesce(l.minutes, 0));
  end if;
  update public.tickets set subtotal_cents = (select coalesce(sum(amount_cents), 0) from public.ticket_lines where ticket_id = t.id and kind = 'service' and removed_at is null),
    updated_at = now() where id = t.id;
  return jsonb_build_object('ok', true);
end $function$;

-- The tech's next booking after this one (within 12h = same working day, any time zone), for the "runs into the next client" warning.
create or replace function public._tech_next(a public.appointments) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('start', n.start_at, 'client', split_part(coalesce(nullif(c.name, ''), n.client_name, ''), ' ', 1))
    from public.appointments n left join public.clients c on c.id = n.client_id
   where n.salon_id = a.salon_id and n.staff_id = a.staff_id and n.id <> a.id
     and n.start_at >= a.start_at and n.start_at < a.start_at + interval '12 hours'
     and n.status not in ('canceled', 'no_show', 'walked_out')
   order by n.start_at limit 1 $$;
revoke all on function public._tech_next(public.appointments) from public, anon, authenticated;

-- −15 / +15 on the phone. Own booking only; in the chair is fine (that's the point), paid is not.
create or replace function public.tech_set_end(p_appt uuid, p_end timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.appointments; me uuid; ts text; floor_at timestamptz; old_end timestamptz;
begin
  select * into a from public.appointments where id = p_appt for update;
  if a.id is null then raise exception 'not allowed'; end if;
  me := public._me_in(a.salon_id);
  if me is null or a.staff_id is distinct from me then raise exception 'not allowed'; end if;
  select t.status into ts from public.tickets t where t.id = a.ticket_id;
  if ts is not null and ts <> 'open' then raise exception 'this ticket is already paid'; end if;
  if a.status not in ('booked', 'confirmed', 'arrived') then raise exception 'not allowed'; end if;
  if not public._tech_may(a.salon_id, 'tech.edit') then raise exception 'Ask the owner to turn on changing your own bookings'; end if;
  floor_at := greatest(a.start_at + interval '15 minutes', date_trunc('minute', now()));
  if p_end is null or p_end < floor_at then raise exception 'can''t end before now'; end if;
  if p_end > a.start_at + interval '8 hours' then raise exception 'at most 8 hours'; end if;
  old_end := a.end_at;
  update public.appointments set end_at = p_end, updated_at = now() where id = a.id returning * into a;
  if old_end is distinct from p_end then
    insert into public.audit_log (salon_id, person_id, action, detail)
    values (a.salon_id, public.my_person_id(), 'booking.tech_time',
            jsonb_build_object('appointment', a.id, 'from', old_end, 'to', p_end));
  end if;
  return jsonb_build_object('ok', true, 'end', a.end_at, 'next', public._tech_next(a));
end $$;
revoke all on function public.tech_set_end(uuid, timestamptz) from public, anon;
grant execute on function public.tech_set_end(uuid, timestamptz) to authenticated;

create or replace function public.tech_ticket(p_ticket uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare t public.tickets; mid uuid; pass boolean; tip jsonb; a public.appointments;
begin
  select * into t from public.tickets where id = p_ticket;
  if t.id is null or not public.is_member(t.salon_id) then raise exception 'not allowed'; end if;
  select m.id into mid from public.memberships m where m.salon_id = t.salon_id and m.person_id = public.my_person_id() and m.archived_at is null;
  select tip_fee_passthrough into pass from public.salons where id = t.salon_id;
  select * into a from public.appointments x where x.ticket_id = t.id and x.staff_id = mid
     and x.status not in ('canceled', 'no_show', 'walked_out') order by x.start_at limit 1;
  select jsonb_build_object(
      'cash_cents', coalesce(sum(l.amount_cents) filter (where l.name <> 'Card tip'), 0),
      'card_cents', coalesce(sum(l.amount_cents) filter (where l.name = 'Card tip'), 0),
      'fee_cents', coalesce(sum(case when l.name = 'Card tip' and pass then
        coalesce((select round(p.fee_cents::numeric * l.amount_cents / nullif(p.amount_cents, 0))::bigint from public.payments p
                  where p.ticket_id = t.id and p.method in ('card_reader', 'pay_link') and p.status = 'paid' order by p.at desc limit 1), 0)
        else 0 end), 0))
    into tip
  from public.ticket_lines l where l.ticket_id = t.id and l.kind = 'tip' and l.removed_at is null and l.staff_id = mid;
  return jsonb_build_object(
    'id', t.id, 'number', t.number, 'status', t.status, 'salon_id', t.salon_id, 'me', mid, 'paid_at', t.paid_at,
    'ready_at', t.ready_at, 'ready_by', (select display_name from public.memberships where id = t.ready_by),
    'salon', (select name from public.salons where id = t.salon_id),
    'client', (select split_part(c.name, ' ', 1) from public.clients c where c.id = t.client_id),
    'my_tip', case when t.status = 'open' then null else tip end,
    'appt', case when a.id is null then null else jsonb_build_object('id', a.id, 'start', a.start_at, 'end', a.end_at,
        'canEdit', public._tech_may(t.salon_id, 'tech.edit'), 'next', public._tech_next(a)) end,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'cents', l.amount_cents, 'staff_id', l.staff_id,
        'minutes', l.minutes, 'added_at', l.added_at, 'phone', l.source = 'phone', 'service_id', l.service_id,
        'staff', (select display_name from public.memberships where id = l.staff_id)) order by l.sort)
      from public.ticket_lines l where l.ticket_id = t.id and l.kind = 'service' and l.removed_at is null), '[]'::jsonb));
end $function$;
