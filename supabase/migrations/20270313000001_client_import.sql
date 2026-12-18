-- Client list import (Dec 18): Settings → Clients & booking → Import clients (also a row on the setup checklist).
-- The screen reads the CSV on the device (src/lib/clientImport.ts) and sends clean rows here in pieces of ≤ 500.
-- Rules:
--   * owner / manager only (is_admin); every import is in the Activity log (client.imported).
--   * same phone already on file = the same client: only EMPTY details are filled, nothing is renamed or overwritten.
--   * a row with no phone matches a client with no phone and the same name (so importing the file twice adds nobody).
--   * text permission is never copied: texts_ok stays false (no proof the client said yes; consent log untouched).
--   * every new client keeps the import's id, so "Undo this import" can archive exactly those (never deleted, and
--     never one who already has a ticket, booking, gift card or points).

alter table public.clients add column if not exists import_batch uuid;
create index if not exists clients_import_batch on public.clients (salon_id, import_batch) where import_batch is not null;

create or replace function public.client_import(p_salon uuid, p_batch uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; c public.clients; ph text; nm text; em text; bd date; nt text;
  n_added int := 0; n_matched int := 0; n_filled int := 0; changed boolean;
begin
  if not public.is_admin(p_salon) then raise exception 'Only the owner or a manager can import clients' using errcode = '42501'; end if;
  if p_batch is null then raise exception 'import id needed'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then raise exception 'send at most 500 clients at a time'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    nm := left(regexp_replace(trim(coalesce(r->>'name', '')), '\s+', ' ', 'g'), 120);
    ph := nullif(r->>'phone', '');
    if ph is not null and ph !~ '^\+1[2-9]\d{9}$' then ph := null; end if;
    em := lower(nullif(trim(coalesce(r->>'email', '')), ''));
    if em is not null and em !~ '^[^\s@]+@[^\s@]+\.[a-z]{2,}$' then em := null; end if;
    begin bd := nullif(r->>'birthday', '')::date; exception when others then bd := null; end;
    nt := left(coalesce(r->>'notes', ''), 1000);
    if nm = '' and ph is null then continue; end if;

    c := null;
    if ph is not null then
      select * into c from public.clients where salon_id = p_salon and phone = ph;
    else
      select * into c from public.clients where salon_id = p_salon and phone is null and lower(name) = lower(nm) and nm <> ''
      order by archived_at nulls first, created_at limit 1;
    end if;

    if c.id is null then
      insert into public.clients (salon_id, phone, name, email, birthday, notes, import_batch)
      values (p_salon, ph, nm, em, bd, nt, p_batch);
      n_added := n_added + 1;
    elsif c.archived_at is not null then
      -- Archived before (e.g. an earlier import that was undone): bring them back with this import.
      update public.clients set archived_at = null, import_batch = p_batch,
        name = case when name = '' then nm else name end, email = coalesce(email, em), birthday = coalesce(birthday, bd),
        notes = case when notes = '' then nt else notes end, updated_at = now()
      where id = c.id;
      n_added := n_added + 1;
    else
      changed := (c.name = '' and nm <> '') or (c.email is null and em is not null) or (c.birthday is null and bd is not null) or (c.notes = '' and nt <> '');
      if changed then
        update public.clients set
          name = case when name = '' then nm else name end, email = coalesce(email, em), birthday = coalesce(birthday, bd),
          notes = case when notes = '' then nt else notes end, updated_at = now()
        where id = c.id;
        n_filled := n_filled + 1;
      end if;
      n_matched := n_matched + 1;
    end if;
  end loop;
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (p_salon, public.my_person_id(), 'client.imported',
    jsonb_build_object('batch', p_batch, 'added', n_added, 'matched', n_matched, 'filled', n_filled));
  return jsonb_build_object('added', n_added, 'matched', n_matched, 'filled', n_filled);
end $$;
revoke execute on function public.client_import(uuid, uuid, jsonb) from public, anon;
grant execute on function public.client_import(uuid, uuid, jsonb) to authenticated;

-- Undo: archive the clients this import ADDED, unless something already happened with them.
create or replace function public.client_import_undo(p_salon uuid, p_batch uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n_off int; n_kept int;
begin
  if not public.is_admin(p_salon) then raise exception 'Only the owner or a manager can undo an import' using errcode = '42501'; end if;
  with gone as (
    update public.clients c set archived_at = now(), updated_at = now()
    where c.salon_id = p_salon and c.import_batch = p_batch and c.archived_at is null
      and not exists (select 1 from public.tickets t where t.client_id = c.id)
      and not exists (select 1 from public.appointments a where a.client_id = c.id)
      and not exists (select 1 from public.gift_cards g where g.client_id = c.id)
      and not exists (select 1 from public.loyalty_ledger l where l.client_id = c.id)
    returning 1)
  select count(*)::int into n_off from gone;
  select count(*)::int into n_kept from public.clients where salon_id = p_salon and import_batch = p_batch and archived_at is null;
  insert into public.audit_log (salon_id, person_id, action, detail)
  values (p_salon, public.my_person_id(), 'client.import_undone', jsonb_build_object('batch', p_batch, 'removed', n_off, 'kept', n_kept));
  return jsonb_build_object('removed', n_off, 'kept', n_kept);
end $$;
revoke execute on function public.client_import_undo(uuid, uuid) from public, anon;
grant execute on function public.client_import_undo(uuid, uuid) to authenticated;

-- Setup checklist: + how many clients are on file (optional row "Client list").
create or replace function public.setup_checks(p_salon uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.salons; b public.salon_business; a public.stripe_accounts;
begin
  if not public.is_admin(p_salon) then raise exception 'Only the owner or a manager can see the setup checklist' using errcode = '42501'; end if;
  select * into s from public.salons where id = p_salon;
  select * into b from public.salon_business where salon_id = p_salon;
  if b.salon_id is null then b.salon_id := p_salon; end if;
  select * into a from public.stripe_accounts where salon_id = p_salon;
  return jsonb_build_object(
    'setupStep', s.setup_step,
    'services', (select count(*)::int from public.services v where v.salon_id = p_salon and v.archived_at is null),
    'invited', (select count(*)::int from public.memberships m where m.salon_id = p_salon and m.archived_at is null and m.role <> 'owner'),
    'joined', (select count(*)::int from public.memberships m where m.salon_id = p_salon and m.archived_at is null and m.role <> 'owner' and m.person_id is not null),
    'stripeLinked', a.account_id is not null,
    'chargesEnabled', coalesce(a.charges_enabled, false),
    'cardSales', (select count(*)::int from public.payments p where p.salon_id = p_salon and p.method in ('card_reader', 'pay_link') and p.status = 'paid'),
    'devices', (select count(*)::int from public.devices d where d.salon_id = p_salon and d.archived_at is null),
    'businessMissing', coalesce(array_length(public._business_missing(b, s), 1), 0),
    'paidTickets', (select count(*)::int from public.tickets t where t.salon_id = p_salon and t.status = 'paid'),
    'closedDays', (select count(*)::int from public.day_closes c where c.salon_id = p_salon),
    'practiceDone', s.practice_at is not null,
    'clients', (select count(*)::int from public.clients k where k.salon_id = p_salon and k.archived_at is null));
end $$;
