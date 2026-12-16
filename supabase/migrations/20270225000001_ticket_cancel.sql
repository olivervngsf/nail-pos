-- Cancel a ticket (Dec 15, Oliver picked C on the review page "Cancel a ticket"):
--   Start = tech or desk · Finish = tech or desk · Cancel + Reopen = desk only (owner, manager, front desk).
--   Every cancel needs a reason, is logged (ticket.canceled) and alerts the owner (notify kind ticket_canceled).
--   A tech can ASK the desk to cancel (ticket.cancel_asked → desk pop-up), and can UNDO their own Start alone in the
--   first 5 minutes when nothing was added (ticket.start_undone: ticket voided, booking back to booked, not alerted
--   as a cancel because nothing happened).
--   A ticket with any money taken (card, cash part, gift card) can't be canceled: use Refund.

alter table public.tickets add column if not exists canceled_at timestamptz;
alter table public.tickets add column if not exists canceled_by uuid references public.memberships(id);
alter table public.tickets add column if not exists cancel_reason text;
alter table public.tickets add column if not exists cancel_note text;
alter table public.tickets add column if not exists cancel_ask_at timestamptz;
alter table public.tickets add column if not exists cancel_ask_by uuid references public.memberships(id);
alter table public.tickets add column if not exists cancel_ask_reason text;
alter table public.tickets add column if not exists cancel_ask_note text;

create or replace function public._cancel_reason_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p in ('client_left', 'other_tech', 'mistake', 'duplicate', 'other')
$$;

create or replace function public._cancel_reason_words(p text) returns text
language sql immutable set search_path = '' as $$
  select case p when 'client_left' then 'Client left' when 'other_tech' then 'Wants another tech'
    when 'mistake' then 'Booked by mistake' when 'duplicate' then 'Duplicate ticket' when 'undo_start' then 'Started by mistake' else 'Other' end
$$;

-- Money already taken on this ticket (card, cash part, gift card) = no cancel.
create or replace function public._ticket_has_money(p_ticket uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.payments p where p.ticket_id = p_ticket and p.status = 'paid')
$$;

-- Desk cancels. p_by = the person who PIN'd in on a salon device (else the signed-in person).
create or replace function public.ticket_cancel(p_ticket uuid, p_reason text, p_note text default null, p_by uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.tickets; who uuid; nm text; v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), ''); cents bigint;
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or not public._is_desk(t.salon_id) then raise exception 'desk only'; end if;
  if not public._cancel_reason_ok(p_reason) then raise exception 'reason required'; end if;
  if p_reason = 'other' and v_note is null then return jsonb_build_object('ok', false, 'reason', 'note'); end if;
  if t.status = 'voided' then return jsonb_build_object('ok', true, 'already', true); end if;
  if t.status <> 'open' then return jsonb_build_object('ok', false, 'reason', 'paid'); end if;
  if public._ticket_has_money(t.id) then return jsonb_build_object('ok', false, 'reason', 'money'); end if;
  who := coalesce((select m.id from public.memberships m where m.id = p_by and m.salon_id = t.salon_id and m.archived_at is null),
                  public._me_in(t.salon_id));
  select display_name into nm from public.memberships where id = who;
  cents := greatest(0, coalesce((select sum(l.amount_cents) from public.ticket_lines l
                                  where l.ticket_id = t.id and l.removed_at is null and l.kind in ('service', 'discount')), 0));
  update public.tickets set status = 'voided', canceled_at = now(), canceled_by = who, cancel_reason = p_reason, cancel_note = v_note,
    cancel_ask_at = null, updated_at = now() where id = t.id;
  update public.pay_requests set status = 'canceled', error = 'ticket canceled', updated_at = now() where ticket_id = t.id and status = 'pending';
  -- The booking leaves the chair: client left = walk-out, anything else = canceled. Reminders stop.
  update public.appointments set status = case when p_reason = 'client_left' then 'walked_out' else 'canceled' end, updated_at = now()
   where ticket_id = t.id and status in ('booked', 'confirmed', 'arrived');
  update public.reminders set status = 'skipped', error = 'ticket canceled'
   where status = 'queued' and appointment_id in (select id from public.appointments where ticket_id = t.id);
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (t.salon_id, public.my_person_id(), 'ticket.canceled',
          jsonb_build_object('ticket', t.id, 'number', t.number, 'reason', p_reason, 'note', v_note, 'by', nm, 'cents', cents,
                             'client', t.client_name, 'asked_by', (select display_name from public.memberships where id = t.cancel_ask_by)));
  perform public._notify(t.salon_id, 'ticket_canceled',
    format('Ticket #%s canceled: %s', t.number, public._cancel_reason_words(p_reason)),
    format('%s canceled it%s ($%s, nothing paid).%s', coalesce(nullif(nm, ''), 'The front desk'),
           case when nullif(t.client_name, '') is not null then ' for ' || t.client_name else '' end,
           to_char(cents / 100.0, 'FM999990.00'), coalesce(' Note: ' || v_note, '')),
    'ticket_canceled:' || t.id);
  return jsonb_build_object('ok', true);
end $$;

-- The old refund/void alert stays for refunds; a canceled ticket has its own alert (every cancel, not only $50+).
create or replace function public._notify_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'refunded' and old.status is distinct from new.status and greatest(new.total_cents, old.total_cents) >= 5000 then
    perform public._notify(new.salon_id, 'refund_big',
      format('Ticket #%s refunded: $%s', new.number, to_char(greatest(new.total_cents, old.total_cents) / 100.0, 'FM999990.00')),
      'Open Checkout or the Activity log to see who did it and who OK''d it.', 'refund_big:' || new.id || ':' || new.status);
  end if;
  if new.status = 'paid' and old.status is distinct from 'paid' and new.subtotal_cents > 0 and new.discount_cents * 5 > new.subtotal_cents then
    perform public._notify(new.salon_id, 'discount_big',
      format('Ticket #%s: %s%% discount ($%s off)', new.number, round(new.discount_cents * 100.0 / new.subtotal_cents), to_char(new.discount_cents / 100.0, 'FM999990.00')),
      'A discount over 20%. It was OK''d at the desk; this is so you know.', 'discount_big:' || new.id);
  end if;
  return new;
end $$;

-- Tech asks the desk to cancel their own open ticket (pop-up on the desk).
create or replace function public.tech_cancel_ask(p_ticket uuid, p_reason text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.tickets; me uuid; v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null then raise exception 'not allowed'; end if;
  me := public._me_in(t.salon_id);
  if me is null or not (t.started_by = me or exists (select 1 from public.ticket_lines l where l.ticket_id = t.id and l.staff_id = me and l.removed_at is null))
    then raise exception 'not allowed'; end if;
  if not public._cancel_reason_ok(p_reason) then raise exception 'reason required'; end if;
  if p_reason = 'other' and v_note is null then return jsonb_build_object('ok', false, 'reason', 'note'); end if;
  if t.status <> 'open' then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  update public.tickets set cancel_ask_at = now(), cancel_ask_by = me, cancel_ask_reason = p_reason, cancel_ask_note = v_note, updated_at = now()
   where id = t.id;
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (t.salon_id, public.my_person_id(), 'ticket.cancel_asked',
          jsonb_build_object('ticket', t.id, 'number', t.number, 'reason', p_reason, 'note', v_note));
  return jsonb_build_object('ok', true);
end $$;

-- Desk says "Keep ticket" to a tech's ask.
create or replace function public.ticket_cancel_keep(p_ticket uuid, p_by uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tickets;
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null or not public._is_desk(t.salon_id) then raise exception 'desk only'; end if;
  if t.cancel_ask_at is null then return; end if;
  update public.tickets set cancel_ask_at = null, updated_at = now() where id = t.id;
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (t.salon_id, public.my_person_id(), 'ticket.cancel_kept', jsonb_build_object('ticket', t.id, 'number', t.number,
          'by', (select display_name from public.memberships where id = p_by and salon_id = t.salon_id)));
end $$;

-- Tech undoes their own Start: only their own ticket, within 5 minutes, nothing added on the phone, no money.
create or replace function public.tech_undo_start(p_ticket uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t public.tickets; me uuid;
begin
  select * into t from public.tickets where id = p_ticket for update;
  if t.id is null then raise exception 'not allowed'; end if;
  me := public._me_in(t.salon_id);
  if me is null or t.started_by is distinct from me then raise exception 'not allowed'; end if;
  if t.status <> 'open' then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if t.created_at < now() - interval '5 minutes' then return jsonb_build_object('ok', false, 'reason', 'late'); end if;
  if public._ticket_has_money(t.id)
     or exists (select 1 from public.ticket_lines l where l.ticket_id = t.id and l.source = 'phone' and l.removed_at is null)
    then return jsonb_build_object('ok', false, 'reason', 'added'); end if;
  update public.tickets set status = 'voided', canceled_at = now(), canceled_by = me, cancel_reason = 'undo_start', updated_at = now()
   where id = t.id;
  -- The booking goes back to waiting for its client (times were moved to "now" at Start; keep them).
  update public.appointments set status = 'booked', ticket_id = null, arrived_at = null, updated_at = now()
   where ticket_id = t.id and status = 'arrived';
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (t.salon_id, public.my_person_id(), 'ticket.start_undone',
          jsonb_build_object('ticket', t.id, 'number', t.number, 'client', t.client_name));
  return jsonb_build_object('ok', true);
end $$;

-- Desk pop-up: tech asks waiting for an answer (last 12 hours).
create or replace function public.cancel_asks(p_salon uuid)
returns table (id uuid, number integer, client_name text, reason text, note text, asked_at timestamptz, asked_by text, appt_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._is_desk(p_salon) then raise exception 'desk only'; end if;
  return query
  select t.id, t.number::integer, coalesce(nullif(c.name, ''), nullif(t.client_name, ''), '')::text, t.cancel_ask_reason, t.cancel_ask_note,
         t.cancel_ask_at, coalesce(m.display_name, '')::text, (select a.id from public.appointments a where a.ticket_id = t.id limit 1)
    from public.tickets t
    left join public.clients c on c.id = t.client_id
    left join public.memberships m on m.id = t.cancel_ask_by
   where t.salon_id = p_salon and t.status = 'open' and t.cancel_ask_at is not null and t.cancel_ask_at > now() - interval '12 hours'
   order by t.cancel_ask_at;
end $$;

-- Desk ticket screen: the cancel facts for one ticket (who, why; an open ask).
create or replace function public.ticket_cancel_info(p_ticket uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.tickets;
begin
  select * into t from public.tickets where id = p_ticket;
  if t.id is null or not public.is_member(t.salon_id) then raise exception 'not allowed'; end if;
  return jsonb_build_object('status', t.status, 'canceledAt', t.canceled_at, 'reason', t.cancel_reason, 'note', t.cancel_note,
    'by', (select display_name from public.memberships where id = t.canceled_by),
    'askAt', t.cancel_ask_at, 'askReason', t.cancel_ask_reason, 'askNote', t.cancel_ask_note,
    'askBy', (select display_name from public.memberships where id = t.cancel_ask_by),
    'money', public._ticket_has_money(t.id));
end $$;

-- Tech ticket page: + when it was started, by whom, and the cancel facts.
create or replace function public.tech_ticket(p_ticket uuid)
 returns jsonb language plpgsql stable security definer set search_path to '' as $function$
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
    'created_at', t.created_at, 'started_by_me', t.started_by is not distinct from mid and mid is not null,
    'canceled_at', t.canceled_at, 'cancel_reason', t.cancel_reason, 'canceled_by', (select display_name from public.memberships where id = t.canceled_by),
    'cancel_ask_at', t.cancel_ask_at, 'cancel_ask_reason', t.cancel_ask_reason,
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

revoke all on function public._cancel_reason_ok(text), public._cancel_reason_words(text), public._ticket_has_money(uuid) from public, anon, authenticated;
revoke all on function public.ticket_cancel(uuid, text, text, uuid), public.tech_cancel_ask(uuid, text, text), public.ticket_cancel_keep(uuid, uuid),
  public.tech_undo_start(uuid), public.cancel_asks(uuid), public.ticket_cancel_info(uuid) from public, anon;
grant execute on function public.ticket_cancel(uuid, text, text, uuid), public.tech_cancel_ask(uuid, text, text), public.ticket_cancel_keep(uuid, uuid),
  public.tech_undo_start(uuid), public.cancel_asks(uuid), public.ticket_cancel_info(uuid) to authenticated;
