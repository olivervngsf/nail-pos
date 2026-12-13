-- Busy payroll: every tech of the Lotus demo salon gets a real salon's day (6–11 tickets, Fri/Sat busiest, Mon quiet,
-- one day off a week), card + cash tips, a few 2-service tickets, clock in/out. So the payout sheet, earnings slips,
-- Numbers and Close day all look like a working salon for ANY range: today, this week, last week, this month, last month.
-- Works on the TEST project ("Lotus Test Nails") and on the LIVE demo salon ("Lotus Demo Nails"; demo data on live is OK, Oliver Nov 20).
-- Picks up every active tech in the salon (incl. ones added by hand, e.g. Calvin, Elang, Mimi), tops each day UP to the target,
-- so tickets already there count. Skips closed days (Close day stays true). Hourly staff (manager, desk) keep their hours.
-- Re-run any time: it first removes only its OWN tickets (ids 5cb50000-…), then rebuilds around today.
-- Paste into Supabase → SQL editor → Run (~30–60 s). Change `days` below for more/less history.

create or replace function pg_temp.busy_ticket(
  p_id uuid, p_at timestamptz, p_client uuid, p_name text, p_tech uuid, p_svcs int[], p_tip bigint, p_card boolean
) returns int language plpgsql as $$
declare
  sid uuid := '7e570000-0000-4000-8000-000000000001';
  desk uuid := '7e570000-0000-4000-8000-0000000000a3';
  num int; sub bigint; mins int; i int := 0; s record; pay_at timestamptz; total bigint;
begin
  insert into public.ticket_counters (salon_id, last) values (sid, 1001) on conflict (salon_id) do update set last = public.ticket_counters.last + 1
  returning last into num;
  insert into public.tickets (id, salon_id, number, client_id, client_name, status, opened_by, created_at, updated_at)
  values (p_id, sid, num, p_client, coalesce(p_name, ''), 'open', desk, p_at, p_at);
  for s in select * from public.services where salon_id = sid and archived_at is null and sort = any (p_svcs) order by array_position(p_svcs, sort::int) loop
    i := i + 1;
    insert into public.ticket_lines (id, salon_id, ticket_id, kind, service_id, staff_id, name, minutes, amount_cents, price_from, sort)
    values (gen_random_uuid(), sid, p_id, 'service', s.id, p_tech, s.name, s.minutes, s.price_cents, s.price_from, i);
  end loop;
  select coalesce(sum(amount_cents), 0), coalesce(sum(minutes), 0) into sub, mins from public.ticket_lines where ticket_id = p_id;
  if p_tip > 0 then
    insert into public.ticket_lines (id, salon_id, ticket_id, kind, staff_id, name, amount_cents, sort)
    values (gen_random_uuid(), sid, p_id, 'tip', p_tech, case when p_card then 'Card tip' else 'Tip' end, p_tip, 1000);
  end if;
  total := sub + p_tip;
  update public.tickets set subtotal_cents = sub, tip_cents = p_tip, total_cents = total where id = p_id;
  pay_at := p_at + make_interval(mins => greatest(mins, 15) + 3);
  if p_card then
    insert into public.payments (id, salon_id, ticket_id, method, amount_cents, tip_cents, fee_cents, stripe_payment_intent, card_brand, card_last4, taken_by, at)
    values (gen_random_uuid(), sid, p_id, 'card_reader', total, p_tip, round(total * 0.027) + 5, 'pi_demo_' || replace(p_id::text, '-', ''),
            (array['visa', 'visa', 'visa', 'mastercard', 'mastercard', 'amex', 'discover'])[1 + floor(random() * 7)::int],
            lpad((floor(random() * 10000))::int::text, 4, '0'), desk, pay_at);
  else
    insert into public.payments (id, salon_id, ticket_id, method, amount_cents, tip_cents, given_cents, change_cents, taken_by, at)
    values (gen_random_uuid(), sid, p_id, 'cash', total, p_tip, ceil(total / 2000.0) * 2000, ceil(total / 2000.0) * 2000 - total, desk, pay_at);
  end if;
  update public.tickets set status = 'paid', paid_at = pay_at, paid_by = desk, updated_at = pay_at where id = p_id;
  update public.loyalty_ledger set at = pay_at where ticket_id = p_id;  -- points trigger stamps now()
  return mins;
end $$;

do $$
declare
  sid uuid := '7e570000-0000-4000-8000-000000000001';
  tz text := 'America/Los_Angeles';
  days int := 62;  -- history: this month + last month (+ a bit)
  today date := (now() at time zone 'America/Los_Angeles')::date;
  -- service "sort" numbers from the Cosmo menu: popular mains (repeats = more often) + add-ons
  mains int[] := array[1, 1, 1, 2, 2, 3, 4, 5, 6, 6, 7, 8, 9, 10, 10, 10, 10, 11, 11, 12, 13, 13, 14, 18, 19, 19, 20, 21, 21, 22, 23, 24, 25, 26, 27, 27, 28, 29];
  extras int[] := array[15, 15, 16, 17, 30, 30, 31, 34];
  walkins text[] := array['Walk-in', 'Walk-in · Anna', 'Walk-in · Tina', 'Walk-in · Hoa', 'Walk-in · Jen', 'Walk-in · Kathy', 'Walk-in · Mary'];
  techs uuid[]; cl uuid[]; t uuid; d date; off int; wd int; dayoff int; star float; target int; have int; k int;
  cur timestamptz; close_at timestamptz; svcs int[]; sub bigint; mins int; tip bigint; card boolean; cid uuid; n int := 0; r float; made int := 0;
begin
  if not exists (select 1 from public.salons where id = sid and name ilike 'Lotus%') then
    raise exception 'Lotus demo salon not found: this file only fills the Lotus test/demo salon';
  end if;
  perform setseed(0.4242);

  -- ---------- remove this file's own tickets from an earlier run ----------
  delete from public.loyalty_ledger where salon_id = sid and ticket_id::text like '5cb50000-%';
  delete from public.receipts where salon_id = sid and ticket_id::text like '5cb50000-%';
  delete from public.payments where salon_id = sid and ticket_id::text like '5cb50000-%';
  delete from public.ticket_lines where salon_id = sid and ticket_id::text like '5cb50000-%';
  delete from public.tickets where salon_id = sid and id::text like '5cb50000-%';

  -- ---------- a few different check / cash splits (only if still the default 100%) ----------
  update public.memberships set check_pct = 80 where id = '7e570000-0000-4000-8000-0000000000a5' and check_pct = 100;  -- Kim
  update public.memberships set check_pct = 60 where id = '7e570000-0000-4000-8000-0000000000a7' and check_pct = 100;  -- Vy

  select array_agg(id order by id) into techs from public.memberships
  where salon_id = sid and role = 'tech' and archived_at is null and pay_type in ('commission', 'booth_rent');
  select array_agg(id order by phone) into cl from public.clients where salon_id = sid;

  foreach t in array techs loop
    dayoff := abs(hashtext(t::text)) % 7;              -- each tech: one fixed day off a week
    star := 0.8 + (abs(hashtext('s' || t::text)) % 50) / 100.0;  -- some techs busier than others (0.8–1.3)
    for off in reverse days..0 loop
      d := today - off;
      wd := extract(dow from d)::int;                  -- 0 = Sunday
      continue when wd = dayoff;
      continue when exists (select 1 from public.day_closes where salon_id = sid and day = d);
      target := round((6 + floor(random() * 4) + case when wd in (5, 6) then 2 when wd = 1 then -2 else 0 end) * star)::int;
      select count(distinct l.ticket_id) into have from public.ticket_lines l join public.tickets tk on tk.id = l.ticket_id
      where l.salon_id = sid and l.staff_id = t and l.kind = 'service' and tk.status = 'paid'
        and (tk.paid_at at time zone tz)::date = d;
      continue when have >= target;

      -- clock in/out if this tech has none that day
      if not exists (select 1 from public.clock_events where salon_id = sid and membership_id = t and kind = 'in'
                     and (at at time zone tz)::date = d) then
        insert into public.clock_events (salon_id, membership_id, kind, source, at)
        values (sid, t, 'in', 'pin', ((d + time '08:50') at time zone tz) + make_interval(mins => floor(random() * 15)::int));
        if off > 0 then
          insert into public.clock_events (salon_id, membership_id, kind, source, at)
          values (sid, t, 'out', 'pin', ((d + time '19:02') at time zone tz) + make_interval(mins => floor(random() * 20)::int));
        end if;
      end if;

      cur := ((d + case when wd = 0 then time '10:00' else time '09:05' end) at time zone tz) + make_interval(mins => floor(random() * 30)::int);
      close_at := (d + case when wd = 0 then time '16:45' else time '18:40' end) at time zone tz;
      for k in 1..(target - have) loop
        svcs := array[mains[1 + floor(random() * array_length(mains, 1))::int]];
        if random() < 0.3 then svcs := svcs || extras[1 + floor(random() * array_length(extras, 1))::int]; end if;
        select coalesce(sum(price_cents), 0), coalesce(sum(minutes), 0) into sub, mins
        from public.services where salon_id = sid and archived_at is null and sort = any (svcs);
        exit when mins = 0 or cur + make_interval(mins => mins) > close_at or cur > now() - interval '20 minutes' - make_interval(mins => mins);
        r := random();
        tip := case when r < 0.07 then 0 else round(sub * (0.15 + random() * 0.09) / 100) * 100 end;
        card := random() < 0.64;
        if not card and tip > 0 then tip := greatest(500, round(tip / 500.0) * 500); end if;  -- cash tips in $5s
        cid := case when random() < 0.78 and cl is not null then cl[1 + floor(random() * array_length(cl, 1))::int] end;
        n := n + 1;
        perform pg_temp.busy_ticket(('5cb50000-0000-4000-8000-' || lpad(to_hex(n), 12, '0'))::uuid, cur, cid,
          case when cid is null then walkins[1 + floor(random() * array_length(walkins, 1))::int] end, t, svcs, tip, card);
        made := made + 1;
        cur := cur + make_interval(mins => mins + 5 + floor(random() * 30)::int);
      end loop;
    end loop;
  end loop;
  raise notice 'Busy payroll: % tickets added for % techs over % days', made, coalesce(array_length(techs, 1), 0), days + 1;
end $$;

-- Check: last 7 days per tech (same numbers as the payout sheet's Services column for that range).
select m.display_name, m.pay_type, m.check_pct, count(distinct x.ticket_id) as tickets, coalesce(sum(x.amount_cents), 0) / 100.0 as services_usd
from public.memberships m
left join (select l.staff_id, l.ticket_id, l.amount_cents from public.ticket_lines l join public.tickets t on t.id = l.ticket_id
           where l.kind = 'service' and t.status = 'paid' and t.paid_at > now() - interval '7 days') x on x.staff_id = m.id
where m.salon_id = '7e570000-0000-4000-8000-000000000001' and m.role = 'tech' and m.archived_at is null
group by 1, 2, 3 order by 4 desc;
