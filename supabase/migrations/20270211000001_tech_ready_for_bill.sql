-- Ready for bill (Dec 13, Oliver + Elang): while the client is in the chair a tech may add services from their phone
-- (upsell, agreed with the client). When the tech taps "Send to front desk" the ticket is ready for bill and LOCKED for
-- techs: no more adds, removes or price changes from a phone. The front desk just takes payment; the desk can still edit
-- the ticket as before, and can "Let the tech add more" (reopen), which is logged.

alter table public.tickets add column if not exists ready_at timestamptz;
alter table public.tickets add column if not exists ready_by uuid references public.memberships(id);

-- One message for every refused phone change, so the app can show plain words.
create or replace function public._tech_ticket_open(t public.tickets) returns void
language plpgsql stable set search_path = '' as $$
begin
  if t.status <> 'open' then raise exception 'this ticket is already paid'; end if;
  if t.ready_at is not null then raise exception 'sent to the front desk'; end if;
end $$;
revoke all on function public._tech_ticket_open(public.tickets) from public, anon, authenticated;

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
            jsonb_build_object('ticket', t.id, 'number', t.number, 'service', sv.name, 'cents', sv.price_cents, 'from_price', sv.price_from));
  end if;
  update public.tickets set subtotal_cents = (select coalesce(sum(amount_cents), 0) from public.ticket_lines where ticket_id = t.id and kind = 'service' and removed_at is null),
    updated_at = now() where id = t.id;
  return jsonb_build_object('ok', true);
end $function$;

create or replace function public.tech_add_custom(p_ticket uuid, p_line uuid, p_name text, p_cents bigint, p_minutes integer default 15)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare t public.tickets; mid uuid; n int; nm text := btrim(coalesce(p_name, '')); added int;
begin
  if length(nm) < 1 or length(nm) > 60 then raise exception 'name: 1 to 60 letters'; end if;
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
            jsonb_build_object('ticket', t.id, 'number', t.number, 'service', nm, 'cents', p_cents, 'custom', true));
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
            jsonb_build_object('ticket', t.id, 'number', t.number, 'service', l.name, 'cents', l.amount_cents));
  end if;
  update public.tickets set subtotal_cents = (select coalesce(sum(amount_cents), 0) from public.ticket_lines where ticket_id = t.id and kind = 'service' and removed_at is null),
    updated_at = now() where id = t.id;
  return jsonb_build_object('ok', true);
end $function$;

-- Tech taps "Send to front desk": only a tech with a service on this ticket, only while open. Once = no-op after.
create or replace function public.tech_ready(p_ticket uuid)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare t public.tickets; mid uuid;
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or not public.is_member(t.salon_id) then raise exception 'not allowed'; end if;
  if t.status <> 'open' then raise exception 'this ticket is already paid'; end if;
  select m.id into mid from public.memberships m where m.salon_id = t.salon_id and m.person_id = public.my_person_id() and m.archived_at is null;
  if mid is null or not exists (select 1 from public.ticket_lines l where l.ticket_id = t.id and l.staff_id = mid and l.kind = 'service' and l.removed_at is null)
    then raise exception 'not allowed'; end if;
  if t.ready_at is not null then return jsonb_build_object('ok', true, 'ready_at', t.ready_at); end if;
  update public.tickets set ready_at = now(), ready_by = mid, updated_at = now() where id = t.id returning * into t;
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (t.salon_id, public.my_person_id(), 'ticket.tech_ready',
          jsonb_build_object('ticket', t.id, 'number', t.number, 'cents', t.subtotal_cents));
  return jsonb_build_object('ok', true, 'ready_at', t.ready_at);
end $function$;
revoke all on function public.tech_ready(uuid) from public, anon;
grant execute on function public.tech_ready(uuid) to authenticated;

-- Front desk: let the tech add more (e.g. the client wants one more thing). Desk roles only, logged.
create or replace function public.ticket_reopen_tech(p_ticket uuid)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare t public.tickets;
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or not public._is_desk(t.salon_id) then raise exception 'not allowed'; end if;
  if t.status <> 'open' then raise exception 'this ticket is already paid'; end if;
  if t.ready_at is null then return jsonb_build_object('ok', true); end if;
  update public.tickets set ready_at = null, ready_by = null, updated_at = now() where id = t.id;
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (t.salon_id, public.my_person_id(), 'ticket.tech_reopened', jsonb_build_object('ticket', t.id, 'number', t.number));
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.ticket_reopen_tech(uuid) from public, anon;
grant execute on function public.ticket_reopen_tech(uuid) to authenticated;

-- The tech's ticket page + My day learn the state.
create or replace function public.tech_ticket(p_ticket uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare t public.tickets; mid uuid; pass boolean; tip jsonb;
begin
  select * into t from public.tickets where id = p_ticket;
  if t.id is null or not public.is_member(t.salon_id) then raise exception 'not allowed'; end if;
  select m.id into mid from public.memberships m where m.salon_id = t.salon_id and m.person_id = public.my_person_id() and m.archived_at is null;
  select tip_fee_passthrough into pass from public.salons where id = t.salon_id;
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
    'lines', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'cents', l.amount_cents, 'staff_id', l.staff_id,
        'staff', (select display_name from public.memberships where id = l.staff_id)) order by l.sort)
      from public.ticket_lines l where l.ticket_id = t.id and l.kind = 'service' and l.removed_at is null), '[]'::jsonb));
end $function$;

create or replace function public.my_appts(p_salon uuid, p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare mid uuid;
begin
  select m.id into mid from public.memberships m
  where m.salon_id = p_salon and m.person_id = public.my_person_id() and m.archived_at is null;
  if mid is null then raise exception 'not a member'; end if;
  if p_to <= p_from or p_to - p_from > interval '45 days' then raise exception 'pick up to 45 days'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', a.id, 'start', a.start_at, 'end', a.end_at, 'staffId', a.staff_id, 'status', a.status, 'source', a.source,
      'note', a.note, 'services', a.services, 'ticketId', a.ticket_id, 'updatedAt', a.updated_at, 'arrivedAt', a.arrived_at,
      'client', jsonb_build_object('id', c.id, 'name', coalesce(nullif(c.name, ''), a.client_name), 'phone', '', 'care', coalesce(c.care, '') <> ''),
      'ticketStatus', (select t.status from public.tickets t where t.id = a.ticket_id),
      'ticketReady', (select t.ready_at is not null from public.tickets t where t.id = a.ticket_id)
    ) order by a.start_at)
    from public.appointments a left join public.clients c on c.id = a.client_id
    where a.salon_id = p_salon and a.staff_id = mid and a.start_at < p_to and a.end_at > p_from), '[]'::jsonb);
end $function$;
