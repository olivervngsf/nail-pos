-- Lotus: every calendar scenario, today through the next 3 months (~92 days). For demos + testing the calendar.
-- Test project, or the live DEMO salon "Lotus Demo Nails" only (Oliver, Nov 20). Never a real salon.
-- Run after test_salon.sql + test_salon_activity.sql (activity = the PAST 3 months + this week; this file = the NEXT 3 months).
-- Optional after this: test_salon_now.sql (the Live board's "right now" scene; both can sit together).
-- Re-run any time: it only removes + rebuilds ITS OWN rows (ids 5ce90000-…), rebuilt around today. Re-running
-- test_salon_activity.sql wipes every booking, so run this file again after it.
--
-- What you'll see (calendar legend = every colour + every corner tag):
--   TODAY      Paid (card + cash) · No-show · Canceled · In the chair (WEB booking + a WALK-IN seated by turn)
--              · Ready for bill (PHONE) · Checked in, waiting for tech (DESK) · Confirmed + Not confirmed later on
--   NEXT 3 MO  ~6–20 bookings a day, fuller up close and thinner far out (like a real book):
--              next 2 days mostly Confirmed, later mostly Not confirmed; a few Canceled ahead (reason in the note)
--              tags: WEB (booking page, Google, Instagram, website, QR, text link) · PHONE · DESK (rebooked at checkout,
--              tech's own phone) · WALK-IN only today (nobody walks in on a future day; the past 3 months have hundreds)
--   PATTERNS   busy Saturdays · Christmas rush (Dec 18–24) · New Year's Eve · Tết rush (Feb 1–5, Lunar New Year = Sat Feb 6)
--              · Valentine's week (Feb 10–14) · quiet Mondays · closed Dec 25 + Jan 1 (grey "Closed" blocks)
--   REPEATS    Jennifer every 2 wks (Linh) · Bà Lan every 3 wks (Thao) · Ashley fill every 3 wks (Kim) · Linda every 4 wks (Linh)
--   GROUPS     bridal party of 5 (Sat Jan 16, one party) · mother + daughter (Dec 23) · birthday trio from Instagram (Feb 13)
--   OTHER      multi-service visits + add-ons · "any tech" bookings · new clients with no profile yet (name only)
--              · a client with no phone · gift card notes (Jennifer's $55 card, January visits paid with Christmas gift cards)
--              · tech breaks + Kim's vacation (Dec 28–Jan 3) + Tết day off (Linh, Thao) · a canceled Valentine's slot re-filled
--   Day-before reminder rows are queued for each upcoming booking with a phone (texts still need the salon's own number).
create temporary sequence if not exists scn_seq;
select setval('pg_temp.scn_seq', 1, false);
create or replace function pg_temp.scn_id() returns uuid language sql as $$
  select ('5ce90000-0000-4000-8000-' || lpad(to_hex(nextval('pg_temp.scn_seq')), 12, '0'))::uuid
$$;

-- One booking. p_client = a client row (or null + p_name = someone with no profile yet). Returns the booking id.
create or replace function pg_temp.scn_book(
  p_client uuid, p_name text, p_staff uuid, p_at timestamptz, p_svcs int[], p_status text, p_source text,
  p_note text default '', p_party uuid default null, p_repeat uuid default null, p_arrived timestamptz default null,
  p_ticket uuid default null, p_seat text default null, p_made timestamptz default null
) returns uuid language plpgsql as $$
declare
  sid uuid := '7e570000-0000-4000-8000-000000000001';
  desk uuid := '7e570000-0000-4000-8000-0000000000a3';
  aid uuid := pg_temp.scn_id(); mins int; js jsonb;
begin
  select coalesce(sum(minutes), 0), coalesce(jsonb_agg(jsonb_build_object('serviceId', id, 'name', name, 'minutes', minutes, 'cents', price_cents)
         order by array_position(p_svcs, sort::int)), '[]')
    into mins, js from public.services where salon_id = sid and sort = any (p_svcs);
  insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status, source, note,
                                   party_id, repeat_rule_id, arrived_at, ticket_id, seat_reason, created_by, created_at, updated_at)
  values (aid, sid, p_client, coalesce((select name from public.clients where id = p_client), p_name), p_staff, p_at,
          p_at + make_interval(mins => greatest(mins, 15)), js, p_status, p_source, coalesce(p_note, ''), p_party, p_repeat, p_arrived, p_ticket,
          p_seat, case when p_source in ('desk', 'phone', 'staff', 'walk_in') then desk end,
          coalesce(p_made, least(now(), p_at) - interval '3 days'), coalesce(p_made, now()));
  return aid;
end $$;

-- A ticket for today's visits: open (in the chair / ready for bill) or paid (cash or card, tip on the tech).
create or replace function pg_temp.scn_ticket(
  p_client uuid, p_name text, p_tech uuid, p_at timestamptz, p_svcs int[], p_tip bigint default 0, p_pay text default null
) returns uuid language plpgsql as $$
declare
  sid uuid := '7e570000-0000-4000-8000-000000000001';
  desk uuid := '7e570000-0000-4000-8000-0000000000a3';
  tid uuid := pg_temp.scn_id(); num int; sub bigint; mins int; total bigint; pay_at timestamptz;
begin
  insert into public.ticket_counters (salon_id, last) values (sid, 1001) on conflict (salon_id) do update set last = public.ticket_counters.last + 1
  returning last into num;
  insert into public.tickets (id, salon_id, number, client_id, client_name, status, opened_by, created_at, updated_at)
  values (tid, sid, num, p_client, coalesce(p_name, ''), 'open', desk, p_at, p_at);
  insert into public.ticket_lines (id, salon_id, ticket_id, kind, service_id, staff_id, name, minutes, amount_cents, price_from, sort)
  select gen_random_uuid(), sid, tid, 'service', s.id, p_tech, s.name, s.minutes, s.price_cents, s.price_from, array_position(p_svcs, s.sort::int)
  from public.services s where s.salon_id = sid and s.sort = any (p_svcs);
  select sum(amount_cents), sum(minutes) into sub, mins from public.ticket_lines where ticket_id = tid;
  if p_pay is null then
    update public.tickets set subtotal_cents = sub, total_cents = sub where id = tid;
    return tid;
  end if;
  if p_tip > 0 then
    insert into public.ticket_lines (id, salon_id, ticket_id, kind, staff_id, name, amount_cents, sort)
    values (gen_random_uuid(), sid, tid, 'tip', p_tech, case when p_pay = 'card_reader' then 'Card tip' else 'Tip' end, p_tip, 1000);
  end if;
  total := sub + p_tip;
  pay_at := p_at + make_interval(mins => mins + 5);
  update public.tickets set subtotal_cents = sub, tip_cents = p_tip, total_cents = total where id = tid;
  if p_pay = 'card_reader' then
    insert into public.payments (id, salon_id, ticket_id, method, amount_cents, tip_cents, fee_cents, stripe_payment_intent, card_brand, card_last4, taken_by, at)
    values (gen_random_uuid(), sid, tid, 'card_reader', total, p_tip, round(total * 0.027) + 5, 'pi_demo_' || replace(tid::text, '-', ''), 'visa', '4242', desk, pay_at);
  else
    insert into public.payments (id, salon_id, ticket_id, method, amount_cents, tip_cents, given_cents, change_cents, taken_by, at)
    values (gen_random_uuid(), sid, tid, 'cash', total, p_tip, ceil(total / 2000.0) * 2000, ceil(total / 2000.0) * 2000 - total, desk, pay_at);
  end if;
  update public.tickets set status = 'paid', paid_at = pay_at, paid_by = desk, updated_at = pay_at where id = tid;
  update public.loyalty_ledger set at = pay_at where ticket_id = tid;
  return tid;
end $$;

-- The next date with this month + day, today or later (so holidays land right whenever the file runs).
create or replace function pg_temp.scn_next(p_m int, p_d int) returns date language sql as $$
  select case when make_date(y, p_m, p_d) >= t then make_date(y, p_m, p_d) else make_date(y + 1, p_m, p_d) end
  from (select (now() at time zone 'America/Los_Angeles')::date as t, extract(year from (now() at time zone 'America/Los_Angeles'))::int as y) x
$$;


do $$
declare
  sid uuid := '7e570000-0000-4000-8000-000000000001';
  tz text := 'America/Los_Angeles';
  today date := (now() at time zone 'America/Los_Angeles')::date;
  t0 timestamptz := date_trunc('minute', now());
  lo uuid := '5ce90000-0000-4000-8000-000000000000';
  hi uuid := '5ce90000-0000-4000-8000-ffffffffffff';
  linh uuid := '7e570000-0000-4000-8000-0000000000a4';
  kim  uuid := '7e570000-0000-4000-8000-0000000000a5';
  tuan uuid := '7e570000-0000-4000-8000-0000000000a6';
  vy   uuid := '7e570000-0000-4000-8000-0000000000a7';
  thao uuid := '7e570000-0000-4000-8000-0000000000a8';
  techs uuid[] := array['7e570000-0000-4000-8000-0000000000a4', '7e570000-0000-4000-8000-0000000000a5', '7e570000-0000-4000-8000-0000000000a6',
                        '7e570000-0000-4000-8000-0000000000a7', '7e570000-0000-4000-8000-0000000000a8']::uuid[];
  mains int[] := array[1, 1, 2, 2, 3, 4, 6, 7, 8, 10, 10, 10, 11, 11, 12, 13, 14, 18, 19, 19, 20, 21, 23, 24, 25, 27, 27, 28];
  extras int[] := array[15, 15, 16, 17, 30, 30, 31, 34];
  -- WEB = web/google/instagram/website/qr/text · PHONE · DESK = desk/staff (tech's own phone)
  srcs text[] := array['web', 'web', 'google', 'google', 'instagram', 'website', 'qr', 'text', 'phone', 'phone', 'phone', 'phone', 'phone',
                       'desk', 'desk', 'desk', 'desk', 'staff'];
  new_names text[] := array['Bao Tran', 'Cindy Ho', 'Danielle Ruiz', 'Fiona Lam', 'Gabby Flores', 'Ivy Dinh', 'Joanna Wu', 'Kayla Brooks',
                            'Natalie Vu', 'Paige Morgan', 'Quinn Tran', 'Sasha Patel', 'Tammy Luu', 'Uyen Pham', 'Whitney Cole'];
  cancel_why text[] := array['Client canceled: out of town', 'Client canceled by text: sick', 'Moved to next week (client asked)',
                             'Canceled on booking page', 'Work trip, will call to rebook'];
  notes text[] := array['', '', '', '', '', '', 'Wants Linh if free', 'Bring her own polish', 'Short nails please', 'Running 10 min late usually',
                        'First visit: found us on Google', 'Christmas design please', 'Asked for a quiet chair'];
  cl uuid[]; d date; off int; wd int; nt int; k int; at timestamptz; tech uuid; cid uuid; nm text; svcs int[]; mins int;
  st text; src text; nt_note text; tries int; ok boolean; r float; opens time; closes time; party uuid; rr uuid; tid uuid; a1 uuid;
begin
  perform setseed(0.3141);

  -- ---------- remove this file's own rows from an earlier run ----------
  delete from public.reminders where appointment_id between lo and hi;
  delete from public.appointments where id between lo and hi;
  delete from public.repeat_rules where id between lo and hi;
  delete from public.loyalty_ledger where ticket_id between lo and hi;
  delete from public.receipts where ticket_id between lo and hi;
  delete from public.payments where ticket_id between lo and hi;
  delete from public.ticket_lines where ticket_id between lo and hi;
  delete from public.tickets where id between lo and hi;

  select array_agg(id order by phone) into cl from public.clients where salon_id = sid;
  if coalesce(array_length(cl, 1), 0) < 90 then raise exception 'Run test_salon.sql + test_salon_activity.sql first (needs the 90 Lotus clients).'; end if;
  -- cl[1] Jennifer · [2] Ashley · [3] Nguyen Thi Lan · [4] Maria · [5] Sarah · [6] Emily · [7] Tran Minh Thu · [8] Linda
  -- [10] Amanda · [12] Rachel · [14] Karen · [15] Stephanie · [16] Lisa · [18] Nicole · [21] Christine · [25] Brittany · [29] Grace

  -- =============== TODAY: one of every colour ===============
  -- Paid this morning (card), paid (cash), no-show, canceled.
  tid := pg_temp.scn_ticket(cl[4], null, linh, t0 - interval '170 minutes', array[10, 15], 1000, 'card_reader');
  perform pg_temp.scn_book(cl[4], null, linh, t0 - interval '170 minutes', array[10, 15], 'done', 'web', '', null, null, t0 - interval '175 minutes', tid);
  tid := pg_temp.scn_ticket(cl[25], null, vy, t0 - interval '140 minutes', array[1], 800, 'cash');
  perform pg_temp.scn_book(cl[25], null, vy, t0 - interval '140 minutes', array[1], 'done', 'phone', '', null, null, t0 - interval '142 minutes', tid);
  perform pg_temp.scn_book(cl[14], null, kim, t0 - interval '120 minutes', array[27], 'no_show', 'web', 'No answer when we called');
  perform pg_temp.scn_book(cl[16], null, thao, t0 + interval '150 minutes', array[11], 'canceled', 'phone', 'Client canceled by text: sick, will rebook');
  -- In the chair: a booked client (WEB) and a walk-in seated by turn (WALK-IN).
  tid := pg_temp.scn_ticket(cl[21], null, kim, t0 - interval '20 minutes', array[20]);
  perform pg_temp.scn_book(cl[21], null, kim, t0 - interval '20 minutes', array[20], 'arrived', 'instagram', '', null, null, t0 - interval '24 minutes', tid);
  tid := pg_temp.scn_ticket(null, 'Walk-in · Bao', tuan, t0 - interval '10 minutes', array[6, 30]);
  perform pg_temp.scn_book(null, 'Walk-in · Bao', tuan, t0 - interval '10 minutes', array[6, 30], 'arrived', 'walk_in', '', null, null, t0 - interval '27 minutes', tid, 'next in turn');
  -- Ready for bill: time is up, ticket not paid (PHONE).
  tid := pg_temp.scn_ticket(cl[18], null, vy, t0 - interval '55 minutes', array[2]);
  perform pg_temp.scn_book(cl[18], null, vy, t0 - interval '55 minutes', array[2], 'arrived', 'phone', '', null, null, t0 - interval '58 minutes', tid);
  -- Checked in at the desk, waiting for Linh (DESK).
  perform pg_temp.scn_book(cl[10], null, linh, t0 + interval '10 minutes', array[13], 'confirmed', 'desk', 'Early, waiting for Linh', null, null, t0 - interval '4 minutes');
  -- Later today: confirmed (WEB) + not confirmed (PHONE) + any tech (WEB).
  perform pg_temp.scn_book(cl[29], null, thao, t0 + interval '75 minutes', array[25], 'confirmed', 'google');
  perform pg_temp.scn_book(null, 'Kayla Brooks', vy, t0 + interval '90 minutes', array[8], 'booked', 'phone', 'New client, no profile yet');
  perform pg_temp.scn_book(cl[12], null, null, t0 + interval '105 minutes', array[10, 17], 'booked', 'web', 'Any tech');

  -- =============== REPEATS (one repeat rule each) ===============
  rr := pg_temp.scn_id();
  insert into public.repeat_rules (id, salon_id, every_weeks, times) values (rr, sid, 2, 7);
  for k in 0..6 loop
    perform pg_temp.scn_book(cl[1], null, linh, ((today + 3 + 14 * k) + time '10:30') at time zone tz, array[10], case when k = 0 then 'confirmed' else 'booked' end,
                             'desk', case when k = 0 then 'Paying with gift card ($55 left)' else 'Every 2 weeks · OPI Bubble Bath' end, null, rr);
  end loop;
  rr := pg_temp.scn_id();
  insert into public.repeat_rules (id, salon_id, every_weeks, times) values (rr, sid, 3, 5);
  for k in 0..4 loop
    d := today + 5 + 21 * k;  d := d + case when extract(dow from d) in (0, 1) then 2 else 0 end;  -- Thao is off Sun + Mon
    perform pg_temp.scn_book(cl[3], null, thao, (d + time '11:00') at time zone tz, array[2], case when k = 0 then 'confirmed' else 'booked' end,
                             'phone', 'Every 3 weeks · low chair (bad knee)', null, rr);
  end loop;
  rr := pg_temp.scn_id();
  insert into public.repeat_rules (id, salon_id, every_weeks, times) values (rr, sid, 3, 5);
  for k in 0..4 loop
    perform pg_temp.scn_book(cl[2], null, kim, ((today + 2 + 21 * k) + time '15:00') at time zone tz, array[21], case when k < 2 then 'confirmed' else 'booked' end,
                             'desk', 'Every 3 weeks · nude + chrome', null, rr);
  end loop;
  rr := pg_temp.scn_id();
  insert into public.repeat_rules (id, salon_id, every_weeks, times) values (rr, sid, 4, 4);
  for k in 0..3 loop
    perform pg_temp.scn_book(cl[8], null, linh, ((today + 6 + 28 * k) + time '13:30') at time zone tz, array[1], 'booked',
                             'phone', 'Every 4 weeks · diabetic: no cutting on toes', null, rr);
  end loop;

  -- =============== GROUPS (party = booked together) ===============
  -- Bridal party: Saturday Jan 16, 5 people, all techs.
  party := pg_temp.scn_id();
  d := pg_temp.scn_next(1, 16);
  perform pg_temp.scn_book(cl[15], null, kim,  (d + time '10:00') at time zone tz, array[23, 30], 'confirmed', 'phone', 'Bridal party · bride (Stephanie)', party);
  perform pg_temp.scn_book(null, 'Megan (bridesmaid)', linh, (d + time '10:00') at time zone tz, array[10, 15], 'confirmed', 'phone', 'Bridal party', party);
  perform pg_temp.scn_book(null, 'Chloe (bridesmaid)', vy,   (d + time '10:00') at time zone tz, array[10, 15], 'confirmed', 'phone', 'Bridal party', party);
  perform pg_temp.scn_book(null, 'Ava (maid of honor)', thao, (d + time '10:00') at time zone tz, array[13], 'confirmed', 'phone', 'Bridal party', party);
  perform pg_temp.scn_book(null, 'Mother of the bride', tuan, (d + time '10:15') at time zone tz, array[12], 'confirmed', 'phone', 'Bridal party', party);
  -- Mother + daughter before Christmas.
  party := pg_temp.scn_id();
  d := pg_temp.scn_next(12, 23);
  perform pg_temp.scn_book(cl[4], null, linh, (d + time '14:00') at time zone tz, array[12], 'confirmed', 'desk', 'With her daughter · Christmas red', party);
  perform pg_temp.scn_book(null, 'Sofia Gonzalez (daughter)', vy, (d + time '14:00') at time zone tz, array[6, 15], 'confirmed', 'desk', 'With her mom · first visit', party);
  -- Birthday trio from Instagram, Valentine's weekend.
  party := pg_temp.scn_id();
  d := pg_temp.scn_next(2, 13);
  perform pg_temp.scn_book(cl[6], null, kim, (d + time '14:00') at time zone tz, array[20, 15], 'booked', 'instagram', 'Birthday trio · hearts design', party);
  perform pg_temp.scn_book(null, 'Jade Kim', linh, (d + time '14:00') at time zone tz, array[10, 15], 'booked', 'instagram', 'Birthday trio', party);
  perform pg_temp.scn_book(null, 'Ruby Chen', tuan, (d + time '14:00') at time zone tz, array[10], 'booked', 'instagram', 'Birthday trio', party);

  -- =============== ONE-OFFS ===============
  -- Long VIP visit, Valentine's eve: gel mani + gel pedi + french + eyebrows.
  perform pg_temp.scn_book(cl[5], null, vy, (pg_temp.scn_next(2, 12) + time '11:00') at time zone tz, array[13, 15, 30], 'confirmed', 'web', 'Valentine''s · no lavender oil');
  -- Valentine's slot: canceled, then re-filled from the waitlist by phone.
  a1 := pg_temp.scn_book(cl[18], null, linh, (pg_temp.scn_next(2, 14) + time '12:00') at time zone tz, array[11], 'canceled', 'web', 'Canceled on booking page (slot re-filled)');
  perform pg_temp.scn_book(cl[7], null, linh, (pg_temp.scn_next(2, 14) + time '12:00') at time zone tz, array[11], 'confirmed', 'phone', 'Took the canceled slot (was on the waitlist)');
  -- Client with no phone.
  perform pg_temp.scn_book(null, 'Bà Hoa (no phone)', thao, ((today + 9) + time '10:00') at time zone tz, array[7], 'booked', 'phone', 'No phone: her son calls for her');
  -- January visits paid with Christmas gift cards.
  for k in 1..3 loop
    perform pg_temp.scn_book(cl[60 + k], null, techs[1 + k], ((pg_temp.scn_next(1, 7) + 3 * k) + time '12:00') at time zone tz,
                             array[(array[10, 11, 13])[k]], 'booked', 'web', 'Paying with a Christmas gift card');
  end loop;

  -- =============== BLOCKS: closed days, vacation, Tết, breaks ===============
  foreach d in array array[pg_temp.scn_next(12, 25), pg_temp.scn_next(1, 1)] loop
    foreach tech in array techs loop
      perform pg_temp.scn_book(null, '', tech, (d + time '09:00') at time zone tz, array[]::int[], 'blocked', 'desk',
                               case when extract(month from d) = 12 then 'Closed · Christmas Day' else 'Closed · New Year''s Day' end);
    end loop;
  end loop;
  for k in 0..6 loop
    continue when pg_temp.scn_next(12, 28) + k = pg_temp.scn_next(1, 1);  -- already closed that day
    perform pg_temp.scn_book(null, '', kim, ((pg_temp.scn_next(12, 28) + k) + time '09:00') at time zone tz, array[]::int[], 'blocked', 'desk', 'Vacation');
  end loop;
  d := pg_temp.scn_next(2, 6);
  perform pg_temp.scn_book(null, '', linh, (d + time '09:00') at time zone tz, array[]::int[], 'blocked', 'desk', 'Tết · day off');
  perform pg_temp.scn_book(null, '', thao, (d + time '09:00') at time zone tz, array[]::int[], 'blocked', 'desk', 'Tết · day off');
  update public.appointments set end_at = date_trunc('day', start_at at time zone tz) at time zone tz + interval '19 hours'
  where id between lo and hi and status = 'blocked';
  -- Lunch breaks for the next 2 weeks (30 min, weekdays).
  for off in 1..14 loop
    d := today + off;
    continue when extract(dow from d) in (0, 6) or d in (pg_temp.scn_next(12, 25), pg_temp.scn_next(1, 1));
    perform pg_temp.scn_book(null, '', linh, (d + time '13:00') at time zone tz, array[]::int[], 'blocked', 'desk', 'Lunch');
    update public.appointments set end_at = start_at + interval '30 minutes' where id between lo and hi and status = 'blocked' and note = 'Lunch' and end_at - start_at <> interval '30 minutes';
  end loop;

  -- =============== THE BOOK: every open day, today + 92 ===============
  for off in 1..92 loop
    d := today + off;
    wd := extract(dow from d)::int;  -- 0 = Sunday
    continue when (extract(month from d) = 12 and extract(day from d) = 25) or (extract(month from d) = 1 and extract(day from d) = 1);
    select h.opens, h.closes into opens, closes from public.salon_hours h where h.salon_id = sid and h.weekday = wd and h.is_open;
    continue when opens is null;
    nt := (array[7, 5, 6, 6, 7, 9, 13])[wd + 1] + floor(random() * 4)::int;           -- quiet Monday, busy Fri + Sat
    -- Far-out days are thinner (people book closer to the day) ...
    nt := round(nt * case when off <= 7 then 0.6 when off <= 14 then 1.0 when off <= 28 then 0.75 when off <= 56 then 0.5 else 0.3 end)::int;
    -- ... except holidays, which fill early.
    if extract(month from d) = 12 and extract(day from d) between 18 and 24 then nt := nt + 7 + case when wd = 6 then 3 else 0 end; end if;
    if extract(month from d) = 12 and extract(day from d) in (30, 31) then nt := nt + 6; end if;
    if extract(month from d) = 2 and extract(day from d) between 1 and 5 then nt := nt + 5; end if;     -- Tết rush (Lunar New Year Feb 6)
    if extract(month from d) = 2 and extract(day from d) between 10 and 14 then nt := nt + 7; end if;   -- Valentine's
    for k in 1..nt loop
      -- client: known regulars + clients, newer clients, or someone new (name only)
      r := random();
      cid := case when r < 0.45 then cl[1 + floor(random() * 30)::int] when r < 0.85 then cl[43 + floor(random() * 48)::int] end;
      nm := case when cid is null then new_names[1 + floor(random() * array_length(new_names, 1))::int] end;
      svcs := array[mains[1 + floor(random() * array_length(mains, 1))::int]];
      if random() < 0.3 then svcs := svcs || extras[1 + floor(random() * array_length(extras, 1))::int]; end if;
      select sum(minutes) into mins from public.services where salon_id = sid and sort = any (svcs);
      -- find a free tech + time (skip days off, blocks, other bookings); else "any tech"
      ok := false; tries := 0;
      while not ok and tries < 8 loop
        tries := tries + 1;
        at := (d + opens) at time zone tz + make_interval(mins => 15 * floor(random() * ((extract(epoch from closes - opens) / 60 - mins) / 15 + 1))::int);
        select usual_staff into tech from public.clients where id = cid;
        if tech is null or random() < 0.4 then tech := techs[1 + floor(random() * 5)::int]; end if;
        continue when (tech = tuan and wd = 2) or (tech = thao and wd in (0, 1)) or (tech = vy and wd = 3);
        ok := not exists (select 1 from public.appointments a where a.salon_id = sid and a.staff_id = tech
                            and a.status not in ('canceled', 'no_show', 'walked_out')
                            and tstzrange(a.start_at, a.end_at) && tstzrange(at, at + make_interval(mins => mins)));
      end loop;
      if not ok then tech := null; end if;
      -- status: close days mostly confirmed, later mostly not; a few canceled ahead
      r := random();
      st := case when r < 0.04 then 'canceled'
                 when r < (case when off <= 2 then 0.75 when off <= 7 then 0.4 else 0.12 end) then 'confirmed' else 'booked' end;
      src := srcs[1 + floor(random() * array_length(srcs, 1))::int];
      nt_note := case when st = 'canceled' then cancel_why[1 + floor(random() * array_length(cancel_why, 1))::int]
                      when tech is null then 'Any tech'
                      when src = 'desk' and random() < 0.5 then 'Rebooked at checkout'
                      when src = 'staff' then 'Booked by tech on her phone'
                      when extract(month from d) = 2 and extract(day from d) between 1 and 5 and random() < 0.5 then 'Tết: wants red + gold'
                      when extract(month from d) = 2 and extract(day from d) between 10 and 14 and random() < 0.5 then 'Valentine''s design'
                      else notes[1 + floor(random() * array_length(notes, 1))::int] end;
      if nt_note = 'Christmas design please' and extract(month from d) <> 12 then nt_note := ''; end if;
      perform pg_temp.scn_book(cid, nm, tech, at, svcs, st, src, nt_note, null, null, null, null, null,
                               least(now(), at) - make_interval(days => floor(random() * least(off + 20, 40))::int, hours => floor(random() * 10)::int));
    end loop;
  end loop;

  -- Booked-at time can't be in the future.
  update public.appointments set created_at = least(created_at, now()), updated_at = least(updated_at, now()) where id between lo and hi;

  -- ---------- day-before reminder rows for upcoming bookings with a phone ----------
  insert into public.reminders (salon_id, appointment_id, kind, send_at, status, channel, to_addr)
  select sid, a.id, 'day_before', a.start_at - interval '1 day', 'queued', 'sms', c.phone
  from public.appointments a join public.clients c on c.id = a.client_id
  where a.id between lo and hi and a.status in ('booked', 'confirmed') and a.arrived_at is null and a.start_at - interval '1 day' > now();

  -- ---------- yellow = messaged, no reply: about half of the not-confirmed bookings in the next 4 days already got a text ----------
  insert into public.reminders (salon_id, appointment_id, kind, send_at, status, channel, to_addr, sent_at)
  select sid, a.id, 'confirm', now() - interval '3 hours', 'sent', 'sms', c.phone, now() - interval '3 hours'
  from public.appointments a join public.clients c on c.id = a.client_id
  where a.id between lo and hi and a.status = 'booked' and a.arrived_at is null
    and a.start_at > now() and a.start_at < now() + interval '4 days' and get_byte(uuid_send(a.id), 15) % 2 = 0;
end $$;

-- What went in (by legend colour + corner tag):
select case when a.status = 'arrived' and a.end_at <= now() then 'Ready for bill' when a.status = 'arrived' then 'In the chair'
            when a.status in ('booked', 'confirmed') and a.arrived_at is not null and a.ticket_id is null then 'Checked in'
            when a.status = 'booked' and exists (select 1 from public.reminders r where r.appointment_id = a.id and r.status = 'sent') then 'Messaged, no reply'
            when a.status = 'booked' then 'Not confirmed' when a.status = 'confirmed' then 'Confirmed' when a.status = 'done' then 'Paid'
            when a.status in ('canceled', 'no_show') then 'Canceled / no-show' else 'Break / closed' end as colour,
       count(*) filter (where a.source in ('web', 'google', 'website', 'instagram', 'qr', 'text')) as web,
       count(*) filter (where a.source = 'phone') as phone,
       count(*) filter (where a.source not in ('web', 'google', 'website', 'instagram', 'qr', 'text', 'phone')) as walk_in,
       count(*) as total
from public.appointments a
where a.id between '5ce90000-0000-4000-8000-000000000000' and '5ce90000-0000-4000-8000-ffffffffffff'
group by 1 order by 1;
