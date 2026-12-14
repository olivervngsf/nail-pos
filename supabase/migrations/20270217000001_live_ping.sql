-- Live updates (Dec 14, Oliver: "after the tech taps Start, why does the front desk take so long to update?").
-- Before: every desk screen asked the server again every 30–60 s, so a tech's Start / Add service / Finish or a Paid
-- on another desk showed up to a minute late. Now the database rings a bell for the salon the moment a ticket, a
-- ticket line, a payment or a booking changes: a Supabase Realtime broadcast on the PRIVATE topic `salon:<salon id>`.
-- The bell carries only the table name (no names, no money); screens then pull the fresh copy they are allowed to see.
-- One bell per salon per table per transaction (a save that touches 10 lines rings once).
-- Who may listen: only people/devices of that salon (`is_member`), via a policy on realtime.messages.
-- Safe without Realtime (local test Postgres): the trigger checks realtime.send exists and never fails a save.

create or replace function public._live_ping() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s uuid := coalesce(case when tg_op = 'DELETE' then null else (to_jsonb(new) ->> 'salon_id')::uuid end,
                     case when tg_op = 'INSERT' then null else (to_jsonb(old) ->> 'salon_id')::uuid end);
  k text;
begin
  if s is null or to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return null; end if;
  k := 'nailpos.live_' || tg_table_name || '_' || replace(s::text, '-', '');
  if coalesce(current_setting(k, true), '') = '1' then return null; end if; -- already rang in this transaction
  perform set_config(k, '1', true);
  begin
    execute 'select realtime.send($1, $2, $3, true)' using jsonb_build_object('t', tg_table_name), 'change', 'salon:' || s::text;
  exception when others then null; -- a bell that can't ring must never stop a save
  end;
  return null;
end $$;
revoke all on function public._live_ping() from public, anon, authenticated;

drop trigger if exists live_ping on public.tickets;
create trigger live_ping after insert or update or delete on public.tickets for each row execute function public._live_ping();
drop trigger if exists live_ping on public.ticket_lines;
create trigger live_ping after insert or update or delete on public.ticket_lines for each row execute function public._live_ping();
drop trigger if exists live_ping on public.payments;
create trigger live_ping after insert or update or delete on public.payments for each row execute function public._live_ping();
drop trigger if exists live_ping on public.appointments;
create trigger live_ping after insert or update or delete on public.appointments for each row execute function public._live_ping();

-- Topic → salon id (null when the topic isn't a salon's).
create or replace function public._live_salon(p_topic text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_topic ~ '^salon:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then substr(p_topic, 7)::uuid end;
$$;

-- Listening rule (only where Supabase Realtime exists).
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists "salon members hear their salon" on realtime.messages';
    execute $p$create policy "salon members hear their salon" on realtime.messages for select to authenticated
      using (realtime.messages.extension = 'broadcast'
        and public._live_salon((select realtime.topic())) is not null
        and public.is_member(public._live_salon((select realtime.topic()))))$p$;
  end if;
end $$;
