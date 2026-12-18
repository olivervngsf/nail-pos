-- REAL SALON DAYS for the Lotus demo salon (test "Lotus Test Nails" or live "Lotus Demo Nails"; demo data on live is OK, Oliver Nov 20).
-- Every number on every screen comes from a real-looking day, not a made-up total (Oliver, Dec 13: "make the salon look like real numbers").
--
-- How a day is made (120 days back to right now, so the last 3 months have a month of history before them):
--   CLIENTS   ~105 regulars per tech. Each regular has: her own tech, her usual service (gel mani, pedicure, acrylic fill…),
--             her rhythm (fills every 2–3 weeks, pedicures every 3–5 weeks), the hour she likes, how she tips (15–25%,
--             a few never), card or cash, the same card every time, and whether she books (web, phone, text, Google,
--             Instagram, rebooked at the desk) or just walks in. ~5% stop coming (Numbers → slipping away).
--             New people walk in or book every day; about half come back and become regulars of the tech who did them.
--   SCHEDULE  Salon hours from Settings. Each tech has a day off (Mon–Thu) and some skip Sunday. Bookings go on the
--             calendar first (15-min grid, her tech if free); walk-ins are seated by the turn list (first free tech,
--             fewest turns), may wait, and leave if the wait is too long (walked out). A few no-shows + cancels.
--             Busier Fri/Sat, quiet Mon, a little busier every month and in December; closed Thanksgiving.
--   TICKETS   One per visit, opened when she sits down, paid when done (card on the reader with Stripe's fee, or cash
--             with change), tip on the tech's line, points by the real loyalty trigger. Every ticket has its booking or
--             walk-in on the calendar. Ticket numbers run in time order for the whole salon (#1001 = the first one).
--             Today: done visits are paid; clients still in the chair have an open ticket.
--   STAFF     Clock in/out for techs, front desk and manager. Every past day is closed at night (drawer counted,
--             $150 left for tomorrow, card total = Stripe), so Close day + Numbers + payout sheet all agree.
--   GIFT      The 3 test gift cards (codes at the end) are sold + used on real visits.
--
-- Keeps: salon, staff, menu, future bookings (calendar file 5ce90000-… and others), clients already on file.
-- Replaces: every PAST ticket, booking, clock-in, day close, points, gift card of this salon (a demo salon only).
-- Re-run any time (rebuilds around now). Paste in Supabase → SQL editor → Run. Takes ~1–2 min.

set statement_timeout = '20min';

drop table if exists pg_temp.rs_work, pg_temp.rs_busy, pg_temp.rs_pool, pg_temp.rs_req, pg_temp.rs_svc;
create temp table rs_work (tech int primary key, in_at timestamptz, out_at timestamptz);
create temp table rs_busy (tech int, s timestamptz, e timestamptz);
create temp table rs_svc (sort int primary key, id uuid, name text, minutes int, cents bigint, price_from boolean);
create temp table rs_pool (cid uuid primary key, name text, tech int, main int, addon int, addon_p float, cadence int,
  tip float, card_p float, brand text, last4 text, book_p float, src text, pref_min int, next_due date, until date);
create temp table rs_req (n serial, at timestamptz, cid uuid, name text, tech int, svcs int[], booked boolean, src text,
  is_new boolean default false, sell_card uuid, sell_cents bigint default 0, pay_card uuid);

create or replace function pg_temp.rs_id(p text, n int) returns uuid language sql immutable as $$
  select (p || '-0000-4000-8000-' || lpad(to_hex(n), 12, '0'))::uuid $$;

-- Earliest start >= p_at for a visit of p_dur minutes: one tech (p_tech) or anyone working (null). p_exact = only exactly p_at.
-- Ties go to the tech with the fewest visits so far today = the turn list.
create or replace function pg_temp.rs_slot(p_at timestamptz, p_dur int, p_tech int, p_exact boolean, out o_tech int, out o_st timestamptz)
language sql as $$
  select w.tech, c.st
  from pg_temp.rs_work w
  cross join lateral (select greatest(p_at, w.in_at) as st union select b.e from pg_temp.rs_busy b where b.tech = w.tech and b.e > p_at) c
  where (p_tech is null or w.tech = p_tech)
    and (not p_exact or c.st = p_at)
    and c.st + make_interval(mins => p_dur) <= w.out_at
    and not exists (select 1 from pg_temp.rs_busy b where b.tech = w.tech and b.s < c.st + make_interval(mins => p_dur) and b.e > c.st)
  order by c.st, (select count(*) from pg_temp.rs_busy b where b.tech = w.tech), random()
  limit 1 $$;

-- One ticket the way checkout makes it: open → service lines (+ gift card sold) → tip line → payment(s) → paid.
-- Card tip = the reader's 15/18/20/25% buttons or whole dollars; cash tip in $5s. Returns the minutes of service.
create or replace function pg_temp.rs_ticket(
  p_id uuid, p_num int, p_at timestamptz, p_client uuid, p_name text, p_tech uuid, p_svcs int[], p_tip float, p_card boolean,
  p_brand text, p_last4 text, p_open boolean, p_taker uuid, p_sell_card uuid, p_sell_cents bigint, p_pay_card uuid
) returns int language plpgsql as $$
declare
  sid uuid := '7e570000-0000-4000-8000-000000000001';
  desk uuid := '7e570000-0000-4000-8000-0000000000a3';
  sub bigint; mins int; tip bigint := 0; total bigint; due bigint; gamt bigint := 0; pay_at timestamptz; i int := 0; s record; pid uuid; given bigint;
begin
  insert into public.tickets (id, salon_id, number, client_id, client_name, status, opened_by, created_at, updated_at)
  values (p_id, sid, p_num, p_client, coalesce(p_name, ''), 'open', desk, p_at, p_at);
  for s in select * from pg_temp.rs_svc where sort = any (p_svcs) order by array_position(p_svcs, sort) loop
    i := i + 1;
    insert into public.ticket_lines (id, salon_id, ticket_id, kind, service_id, staff_id, name, minutes, amount_cents, price_from, sort)
    values (gen_random_uuid(), sid, p_id, 'service', s.id, p_tech, s.name, s.minutes, s.cents, s.price_from, i);
  end loop;
  select coalesce(sum(amount_cents), 0), coalesce(sum(minutes), 0) into sub, mins from public.ticket_lines where ticket_id = p_id;
  if p_sell_card is not null then
    insert into public.ticket_lines (id, salon_id, ticket_id, kind, name, amount_cents, gift_card_id, sort)
    values (gen_random_uuid(), sid, p_id, 'gift_sale', 'Gift card', p_sell_cents, p_sell_card, 950);
  end if;
  if p_open then
    update public.tickets set subtotal_cents = sub, gift_cents = coalesce(p_sell_cents, 0), total_cents = sub + coalesce(p_sell_cents, 0) where id = p_id;
    return mins;
  end if;
  if p_tip > 0 then
    if p_card then
      tip := case when random() < 0.7
                  then round(sub * (select x from unnest(array[0.15, 0.18, 0.20, 0.25]) x order by abs(x - p_tip) limit 1))
                  else greatest(100, round(sub * p_tip / 100) * 100) end;
    else
      tip := greatest(500, round(sub * p_tip / 500) * 500);
    end if;
    insert into public.ticket_lines (id, salon_id, ticket_id, kind, staff_id, name, amount_cents, sort)
    values (gen_random_uuid(), sid, p_id, 'tip', p_tech, case when p_card then 'Card tip' else 'Tip' end, tip, 1000);
  end if;
  total := sub + tip + coalesce(p_sell_cents, 0);
  update public.tickets set subtotal_cents = sub, tip_cents = tip, gift_cents = coalesce(p_sell_cents, 0), total_cents = total where id = p_id;
  pay_at := p_at + make_interval(mins => greatest(mins, 15) + 2 + floor(random() * 5)::int);
  due := total;
  if p_pay_card is not null then
    gamt := least(public._gift_balance(p_pay_card), sub);
    if gamt > 0 then
      pid := gen_random_uuid();
      insert into public.payments (id, salon_id, ticket_id, method, amount_cents, gift_card_id, card_last4, taken_by, at)
      select pid, sid, p_id, 'gift_card', gamt, g.id, g.last4, p_taker, pay_at from public.gift_cards g where g.id = p_pay_card;
      insert into public.gift_card_ledger (salon_id, card_id, ticket_id, payment_id, change_cents, reason, by_member, at)
      values (sid, p_pay_card, p_id, pid, -gamt, 'used', p_taker, pay_at);
      if public._gift_balance(p_pay_card) = 0 then update public.gift_cards set status = 'used_up' where id = p_pay_card; end if;
      due := due - gamt;
    end if;
  end if;
  if due > 0 then
    if p_card then
      insert into public.payments (id, salon_id, ticket_id, method, amount_cents, tip_cents, fee_cents, stripe_payment_intent, card_brand, card_last4, taken_by, at)
      values (gen_random_uuid(), sid, p_id, 'card_reader', due, tip, round(due * 0.027) + 5, 'pi_demo_' || replace(p_id::text, '-', ''),
              p_brand, p_last4, p_taker, pay_at);
    else
      given := case when random() < 0.35 then due else ceil(due / 2000.0) * 2000 end;   -- exact, or a few $20s back with change
      insert into public.payments (id, salon_id, ticket_id, method, amount_cents, tip_cents, given_cents, change_cents, taken_by, at)
      values (gen_random_uuid(), sid, p_id, 'cash', due, tip, given, given - due, p_taker, pay_at);
    end if;
  end if;
  update public.tickets set status = 'paid', paid_at = pay_at, paid_by = p_taker, updated_at = pay_at where id = p_id;
  update public.loyalty_ledger set at = pay_at where ticket_id = p_id;                                -- triggers stamp now()
  update public.gift_card_ledger set at = pay_at where ticket_id = p_id and reason in ('sold', 'reload');
  return mins;
end $$;

do $$
declare
  sid uuid := '7e570000-0000-4000-8000-000000000001';
  tz text := 'America/Los_Angeles';
  owner uuid := '7e570000-0000-4000-8000-0000000000a1';
  mgr uuid := '7e570000-0000-4000-8000-0000000000a2';
  desk uuid := '7e570000-0000-4000-8000-0000000000a3';
  days int := 120;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  d0 date := (now() at time zone 'America/Los_Angeles')::date - 120;
  mains int[] := array[10, 10, 10, 10, 10, 1, 1, 1, 2, 2, 3, 4, 5, 6, 6, 8, 8, 9, 11, 11, 11, 12, 12, 13, 13, 14, 7,
                       19, 19, 19, 21, 21, 24, 25, 26, 27, 27, 27, 28, 29];
  srcs text[] := array['desk', 'desk', 'desk', 'phone', 'phone', 'web', 'web', 'web', 'google', 'text', 'text', 'instagram'];
  new_srcs text[] := array['walk_in', 'walk_in', 'walk_in', 'kiosk', 'google', 'google', 'google', 'instagram', 'instagram', 'web', 'website', 'qr', 'text', 'phone'];
  firsts text[] := array['Jennifer', 'Ashley', 'Tiffany', 'Vanessa', 'Crystal', 'Jasmine', 'Monica', 'Erica', 'Kelly', 'Heather', 'Thao', 'Ngoc',
    'Yen', 'Priya', 'Sofia', 'Chloe', 'Ava', 'Mia', 'Zoe', 'Lily', 'Jade', 'Ruby', 'Amanda', 'Brianna', 'Carmen', 'Denise', 'Elena', 'Fiona',
    'Gabriela', 'Hana', 'Irene', 'Julia', 'Kayla', 'Lauren', 'Mariana', 'Natalie', 'Olivia', 'Paula', 'Quynh', 'Rosa', 'Samantha', 'Tamara',
    'Uyen', 'Valerie', 'Wendy', 'Ximena', 'Yvonne', 'Hoa', 'Lien', 'Trang', 'Huong', 'Mai', 'Phuong', 'Diana', 'Grace', 'Hannah', 'Isabel',
    'Katie', 'Lucy', 'Megan', 'Nina', 'Rachel', 'Sarah', 'Tina', 'Anna', 'Kathy', 'Mary', 'Linda', 'Susan', 'Karen', 'Nancy', 'Betty'];
  lasts text[] := array['Nguyen', 'Tran', 'Le', 'Garcia', 'Smith', 'Lopez', 'Kim', 'Chen', 'Reyes', 'Bui', 'Do', 'Shah', 'Young', 'Hill',
    'Baker', 'Cruz', 'Ho', 'Ward', 'Pham', 'Vu', 'Martinez', 'Johnson', 'Williams', 'Brown', 'Davis', 'Rodriguez', 'Wilson', 'Anderson',
    'Thomas', 'Moore', 'Jackson', 'Lee', 'Patel', 'Wong', 'Park', 'Hernandez', 'Flores', 'Rivera', 'Torres', 'Huynh', 'Dang', 'Truong'];
  brands text[] := array['visa', 'visa', 'visa', 'visa', 'mastercard', 'mastercard', 'amex', 'discover'];
  techs uuid[]; nt int; t_off int[] := '{}'; i int; k int; d date; wd int; h record; open_at timestamptz; close_at timestamptz;
  f float; q record; p record; dur int; tsel int; st timestamptz; tk int; sub_m int; n_tk int := 0; n_ap int := 0; n_cl int := 0;
  v_cid uuid; v_nm text; svcs int[]; v_mn int; p_due float; n_new int; is_client boolean; v_src text; arr timestamptz; tid uuid; aid uuid;
  first_in timestamptz; last_out timestamptz; g1 uuid; g2 uuid; g3 uuid; c_jen uuid; c_rachel uuid; c_sarah uuid;
  sm jsonb; v_exp bigint; counted bigint; diff bigint; rest bigint; cnt jsonb; bill int; nb int; closer uuid; taker uuid;
  reason text; fdef text; v_tip float; v_card float; v_brand text; v_last4 text; walked int := 0; noshow int := 0; existing int; hrs_w int[]; hr int;
begin
  if not exists (select 1 from public.salons where id = sid and name ilike 'Lotus%') then
    raise exception 'Lotus demo salon not found: this file only fills the Lotus test/demo salon';
  end if;
  perform setseed(0.2026);
  perform set_config('nailpos.consent_source', 'desk', true);
  perform set_config('nailpos.consent_words', 'OK to text me about my visits (asked at the front desk)', true);

  -- ======================= 1. clear the PAST (future bookings stay) =======================
  create temp table rs_del_tk on commit drop as
    select t.id from public.tickets t where t.salon_id = sid
      and not exists (select 1 from public.appointments a where a.ticket_id = t.id and a.start_at >= now());
  delete from public.loyalty_ledger where salon_id = sid;
  delete from public.gift_card_ledger where salon_id = sid;
  delete from public.refunds where salon_id = sid;
  delete from public.stripe_events where ticket_id in (select id from rs_del_tk);
  delete from public.pay_requests where ticket_id in (select id from rs_del_tk);
  delete from public.receipts where ticket_id in (select id from rs_del_tk);
  delete from public.discount_approvals where ticket_id in (select id from rs_del_tk);
  update public.client_notes set ticket_id = null where ticket_id in (select id from rs_del_tk);
  update public.client_photos set ticket_id = null where ticket_id in (select id from rs_del_tk);
  delete from public.payments where salon_id = sid and (ticket_id in (select id from rs_del_tk) or gift_card_id is not null);
  delete from public.ticket_lines where ticket_id in (select id from rs_del_tk);
  update public.gift_cards set replaced_by = null where salon_id = sid;
  delete from public.gift_attempts where salon_id = sid;
  delete from public.gift_cards where salon_id = sid;
  delete from public.tickets where id in (select id from rs_del_tk);
  delete from public.reminders where appointment_id in (select id from public.appointments where salon_id = sid and start_at < now());
  delete from public.appointments where salon_id = sid and start_at < now();
  delete from public.clock_fixes where event_id in (select id from public.clock_events where salon_id = sid and at < now());
  delete from public.clock_events where salon_id = sid and at < now();
  delete from public.day_closes where salon_id = sid;
  delete from public.audit_log where salon_id = sid and action = 'day.closed';
  -- clients this file made last time
  update public.appointments set client_id = null where salon_id = sid and client_id::text like '5cb80000-%';
  delete from public.text_consents where salon_id = sid and client_id::text like '5cb80000-%';
  delete from public.client_notes where salon_id = sid and client_id::text like '5cb80000-%';
  delete from public.client_photos where salon_id = sid and client_id::text like '5cb80000-%';
  delete from public.client_private where salon_id = sid and client_id::text like '5cb80000-%';
  delete from public.clients where salon_id = sid and id::text like '5cb80000-%';

  -- ======================= 2. techs, menu =======================
  select array_agg(id order by created_at, id) into techs from public.memberships
  where salon_id = sid and role = 'tech' and archived_at is null and pay_type in ('commission', 'booth_rent');
  nt := coalesce(array_length(techs, 1), 0);
  if nt = 0 then raise exception 'no techs in the salon'; end if;
  for i in 1..nt loop t_off := t_off || (1 + (i - 1) % 4); end loop;   -- day off Mon/Tue/Wed/Thu in turn; every 3rd tech also off Sunday
  insert into rs_svc select sort, id, name, minutes, price_cents, price_from from public.services
  where salon_id = sid and archived_at is null and sort between 1 and 37;

  -- ======================= 3. clients: the ones on file + regulars to ~105 per tech =======================
  select count(*) into existing from public.clients where salon_id = sid and archived_at is null;
  insert into public.clients (id, salon_id, phone, name, email, language, texts_ok, birthday, created_at)
  select pg_temp.rs_id('5cb80000', n), sid, '+1669555' || lpad(n::text, 4, '0'), fn || ' ' || ln,
         case when n % 5 < 2 then lower(fn) || '.' || lower(ln) || n || '@example.com' end,
         case when fn in ('Thao', 'Ngoc', 'Yen', 'Quynh', 'Uyen', 'Hoa', 'Lien', 'Trang', 'Huong', 'Mai', 'Phuong') then 'vi' else 'en' end,
         n % 6 <> 0, case when n % 2 = 0 then date '1960-01-01' + (n * 137) % 15000 end,
         now() - make_interval(days => 130 + (n * 53) % 900)
  from (select n, firsts[1 + (n * 7) % array_length(firsts, 1)] fn, lasts[1 + (n * 11 + n / 9) % array_length(lasts, 1)] ln
        from generate_series(1, greatest(0, 105 * nt - existing)) n) x;
  n_cl := greatest(0, 105 * nt - existing);

  insert into rs_pool (cid, name, tech, main, pref_min)
  select c.id, c.name, coalesce(array_position(techs, c.usual_staff), 1 + floor(random() * nt)::int),
         mains[1 + floor(random() * array_length(mains, 1))::int],
         (array[9, 10, 10, 11, 11, 12, 12, 12, 13, 13, 14, 15, 16, 16, 17, 17, 17, 18])[1 + floor(random() * 18)::int] * 60 + 15 * floor(random() * 4)::int
  from public.clients c where c.salon_id = sid and c.archived_at is null;
  update rs_pool set
    cadence = case when main in (19, 21, 24) then 14 + floor(random() * 8)
                   when main in (8, 10, 25, 26, 27, 28, 29) then 14 + floor(random() * 11)
                   when main = 6 then 10 + floor(random() * 12)
                   when main in (7, 12, 13, 14) then 18 + floor(random() * 13)
                   else 21 + floor(random() * 15) end,
    addon = case when main in (1, 2, 3, 4, 5, 9, 11) then (array[30, 30, 34, 31, 17])[1 + floor(random() * 5)::int]
                 else (array[15, 15, 30, 31, 16])[1 + floor(random() * 5)::int] end,
    addon_p = 0.05 + random() * 0.35,
    tip = case when random() < 0.04 then 0 else 0.14 + random() * 0.11 end,
    card_p = case when random() < 0.7 then 0.93 else 0.12 end,
    brand = brands[1 + floor(random() * 8)::int], last4 = lpad(floor(random() * 10000)::int::text, 4, '0'),
    book_p = case when random() < 0.6 then 0.85 else 0.15 end,
    src = srcs[1 + floor(random() * array_length(srcs, 1))::int],
    until = case when random() < 0.05 then d0 + 40 + floor(random() * 60)::int end;
  update rs_pool set next_due = d0 + floor(random() * cadence)::int;

  -- Gift card regulars (same people as the calendar file): Jennifer, Rachel, Sarah if on file.
  select id into c_jen from public.clients where salon_id = sid and phone = '+14085551001';
  select id into c_rachel from public.clients where salon_id = sid and phone = '+14085551012';
  select id into c_sarah from public.clients where salon_id = sid and phone = '+14085551005';
  insert into public.gift_cards (salon_id, code_hash, last4, kind, status, made_by)
  select sid, public._gift_hash(b || public._gift_check(b)), right(b || public._gift_check(b), 4), 'digital', 'in_stock', 'desk'
  from unnest(array['LQTUTESTCARDX25', 'LQTUTESTCARDX55', 'LQTUTESTCARDX99']) b;
  select id into g1 from public.gift_cards where salon_id = sid and code_hash = public._gift_hash('LQTUTESTCARDX25' || public._gift_check('LQTUTESTCARDX25'));
  select id into g2 from public.gift_cards where salon_id = sid and code_hash = public._gift_hash('LQTUTESTCARDX55' || public._gift_check('LQTUTESTCARDX55'));
  select id into g3 from public.gift_cards where salon_id = sid and code_hash = public._gift_hash('LQTUTESTCARDX99' || public._gift_check('LQTUTESTCARDX99'));
  update public.gift_cards set sent_to = '+14085551012', from_name = 'Mom', message = 'Happy birthday Rachel!' where id = g2;

  -- ======================= 4. day by day =======================
  for k in 0..days loop
    d := d0 + k;
    wd := extract(dow from d)::int;
    select * into h from public.salon_hours where salon_id = sid and weekday = wd;
    continue when h is null or not h.is_open;
    continue when extract(month from d) = 11 and wd = 4 and extract(day from d) between 22 and 28;   -- Thanksgiving
    continue when to_char(d, 'MM-DD') in ('12-25', '01-01');
    open_at := (d + h.opens) at time zone tz;
    close_at := (d + h.closes) at time zone tz;
    continue when open_at > now();
    f := (array[0.9, 0.7, 0.85, 0.9, 1.0, 1.25, 1.4])[wd + 1] * (0.9 + 0.2 * k / days) * case when extract(month from d) = 12 then 1.12 else 1 end;
    taker := case when wd = 1 then mgr else desk end;   -- Hanh is off Mondays: Mai takes the money

    truncate rs_work, rs_busy, rs_req;
    insert into rs_work select g, open_at, close_at from generate_series(1, nt) g
    where t_off[g] <> wd and not (wd = 0 and g % 3 = 0);
    -- bookings already on the calendar for today (future part of today) keep their tech busy
    insert into rs_busy select array_position(techs, a.staff_id), a.start_at, a.end_at from public.appointments a
    where a.salon_id = sid and a.staff_id = any (techs) and a.start_at >= open_at and a.start_at < close_at
      and a.status not in ('canceled', 'no_show', 'walked_out');

    -- regulars whose time has come (most come within a few days of due)
    p_due := least(0.85, 0.3 * f);
    insert into rs_req (at, cid, name, tech, svcs, booked, src)
    select open_at + make_interval(mins => greatest(0, least(extract(epoch from close_at - open_at)::int / 60 - 60,
             rp.pref_min - extract(hour from h.opens)::int * 60 + case when random() < 0.5 then 0 else (floor(random() * 9)::int - 4) * 15 end))),
           rp.cid, rp.name, rp.tech,
           case when random() < 0.08 then array[mains[1 + floor(random() * array_length(mains, 1))::int]]
                when random() < rp.addon_p then array[rp.main, rp.addon] else array[rp.main] end,
           random() < rp.book_p, rp.src
    from rs_pool rp where rp.next_due <= d and (rp.until is null or rp.until >= d) and random() < p_due;
    update rs_req set at = at + make_interval(mins => floor(random() * 15)::int) where not booked;   -- walk-ins come in any minute
    -- someone new walks in or books (some leave a phone and become clients, some just a first name)
    n_new := round((0.6 + random() * 0.8) * nt * 0.55 * f)::int;
    for i in 1..n_new loop
      v_src := new_srcs[1 + floor(random() * array_length(new_srcs, 1))::int];
      v_mn := mains[1 + floor(random() * array_length(mains, 1))::int];
      v_mn := case v_mn when 19 then 18 when 21 then 20 when 24 then 23 else v_mn end;   -- first visit = full set, fills later
      hr := (array[9, 10, 11, 11, 12, 12, 13, 13, 14, 15, 16, 16, 17, 17, 17, 18])[1 + floor(random() * 16)::int];
      arr := greatest(open_at, ((d + make_time(hr, 0, 0)) at time zone tz) + make_interval(mins => floor(random() * 60)::int));
      insert into rs_req (at, cid, name, tech, svcs, booked, src, is_new)
      values (case when v_src in ('walk_in', 'kiosk') then arr else date_bin('15 minutes', arr, open_at) end, null,
              case when random() < 0.6 then 'NEW' else firsts[1 + floor(random() * array_length(firsts, 1))::int] end,
              null, case when random() < 0.2 then array[v_mn, (array[15, 30, 31])[1 + floor(random() * 3)::int]] else array[v_mn] end,
              v_src not in ('walk_in', 'kiosk'), v_src, true);
    end loop;
    -- gift card story (same as the calendar file's notes)
    if c_jen is not null and d = today - 18 then
      insert into rs_req (at, cid, name, tech, svcs, booked, src, sell_card, sell_cents)
      select (d + time '14:00') at time zone tz, cid, name, tech, array[main], true, 'phone', g1, 10000 from rs_pool where cid = c_jen; end if;
    if c_rachel is not null and d = today - 11 then
      insert into rs_req (at, cid, name, tech, svcs, booked, src, sell_card, sell_cents)
      select (d + time '11:30') at time zone tz, cid, name, tech, array[main], true, 'text', g2, 5000 from rs_pool where cid = c_rachel; end if;
    if c_sarah is not null and d = today - 6 then
      insert into rs_req (at, cid, name, tech, svcs, booked, src, sell_card, sell_cents)
      select (d + time '16:00') at time zone tz, cid, name, tech, array[main], true, 'web', g3, 2500 from rs_pool where cid = c_sarah; end if;
    if c_jen is not null and d = today - 4 then
      insert into rs_req (at, cid, name, tech, svcs, booked, src, pay_card)
      select (d + time '10:30') at time zone tz, cid, name, tech, array[10], true, 'desk', g1 from rs_pool where cid = c_jen; end if;
    if c_rachel is not null and d = today - 2 then
      insert into rs_req (at, cid, name, tech, svcs, booked, src, pay_card)
      select (d + time '15:45') at time zone tz, cid, name, tech, array[2, 30], true, 'text', g2 from rs_pool where cid = c_rachel; end if;
    delete from rs_req r where r.cid is not null and r.sell_card is null and r.pay_card is null
      and exists (select 1 from rs_req x where x.cid = r.cid and (x.sell_card is not null or x.pay_card is not null));

    -- bookings first (calendar), then walk-ins in the order they came in (turn list)
    for q in select * from rs_req order by not booked, case when booked then random() end, at loop
      select coalesce(sum(minutes), 0) into dur from rs_svc where sort = any (q.svcs);
      continue when dur = 0;
      continue when q.at > now() - interval '10 minutes';
      tsel := null; st := null;
      if q.booked then
        for i in 0..10 loop
          select o_tech, o_st into tsel, st from pg_temp.rs_slot(q.at + make_interval(mins => 15 * i), dur, q.tech, true);
          exit when tsel is not null;
          select o_tech, o_st into tsel, st from pg_temp.rs_slot(q.at + make_interval(mins => 15 * i), dur, null, true);
          exit when tsel is not null;
        end loop;
        if tsel is null then   -- fully booked that day: she books another day
          update rs_pool set next_due = d + 1 + floor(random() * 3)::int where cid = q.cid;
          continue;
        end if;
      else
        select o_tech, o_st into tsel, st from pg_temp.rs_slot(q.at, dur, null, false);
        if q.tech is not null then   -- a regular waits a little for her own tech
          select o_tech, o_st into p from pg_temp.rs_slot(q.at, dur, q.tech, false);
          if p.o_tech is not null and (st is null or p.o_st <= st + interval '25 minutes') then tsel := p.o_tech; st := p.o_st; end if;
        end if;
        if tsel is null or (st - q.at > interval '45 minutes' and random() < 0.6) then   -- too long a wait: she leaves
          n_ap := n_ap + 1; walked := walked + 1;
          insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status, source, arrived_at, created_by, created_at, updated_at)
          values (pg_temp.rs_id('5cb70000', n_ap), sid, q.cid, case when q.name = 'NEW' then 'Walk-in' else q.name end, null, q.at, q.at + make_interval(mins => dur),
                  (select jsonb_agg(jsonb_build_object('serviceId', s.id, 'name', s.name, 'minutes', s.minutes, 'cents', s.cents)) from rs_svc s where s.sort = any (q.svcs)),
                  'walked_out', case when q.src = 'kiosk' then 'kiosk' else 'walk_in' end, q.at, desk, q.at, q.at + interval '50 minutes');
          continue;
        end if;
      end if;
      continue when st > now() - interval '5 minutes';   -- today: hasn't sat down yet

      -- no-shows + cancels (bookings only)
      if q.booked and q.sell_card is null and q.pay_card is null and random() < 0.06 then
        n_ap := n_ap + 1;
        if random() < 0.5 then
          noshow := noshow + 1;
          insert into rs_busy values (tsel, st, st + make_interval(mins => dur));   -- the chair sat empty
        end if;
        insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status, source, created_by, created_at, updated_at)
        values (pg_temp.rs_id('5cb70000', n_ap), sid, q.cid, case when q.name = 'NEW' then (array['Brenda', 'Cindy', 'Dana', 'Eva'])[1 + floor(random() * 4)::int] else q.name end,
                techs[tsel], st, st + make_interval(mins => dur),
                (select jsonb_agg(jsonb_build_object('serviceId', s.id, 'name', s.name, 'minutes', s.minutes, 'cents', s.cents)) from rs_svc s where s.sort = any (q.svcs)),
                case when random() < 0.5 then 'no_show' else 'canceled' end, case when q.src = 'desk' then 'phone' else q.src end, desk,
                st - make_interval(days => 1 + floor(random() * 10)::int), st);
        if q.cid is not null then update rs_pool set next_due = d + 5 + floor(random() * 5)::int where cid = q.cid; end if;
        continue;
      end if;

      -- a new person who leaves her phone becomes a client (+ a regular of this tech half the time)
      v_cid := q.cid; v_nm := q.name;
      if q.is_new and q.name = 'NEW' then
        n_cl := n_cl + 1;
        v_cid := pg_temp.rs_id('5cb80000', n_cl);
        v_nm := firsts[1 + floor(random() * array_length(firsts, 1))::int] || ' ' || lasts[1 + floor(random() * array_length(lasts, 1))::int];
        insert into public.clients (id, salon_id, phone, name, email, language, texts_ok, usual_staff, created_at)
        values (v_cid, sid, '+1669555' || lpad(n_cl::text, 4, '0'), v_nm, case when random() < 0.4 then 'client' || n_cl || '@example.com' end,
                'en', random() < 0.8, techs[tsel], q.at - interval '5 minutes');
        if random() < 0.55 then
          v_mn := case q.svcs[1] when 18 then 19 when 20 then 21 when 23 then 24 else q.svcs[1] end;
          insert into rs_pool (cid, name, tech, main, addon, addon_p, cadence, tip, card_p, brand, last4, book_p, src, pref_min, next_due)
          values (v_cid, v_nm, tsel, v_mn, (array[15, 30, 31, 34])[1 + floor(random() * 4)::int], 0.05 + random() * 0.3,
                  case when v_mn in (19, 21, 24, 8, 10, 25, 26, 27, 28, 29) then 14 + floor(random() * 10) else 21 + floor(random() * 14) end,
                  case when random() < 0.05 then 0 else 0.14 + random() * 0.11 end, case when random() < 0.7 then 0.93 else 0.12 end,
                  brands[1 + floor(random() * 8)::int], lpad(floor(random() * 10000)::int::text, 4, '0'),
                  case when random() < 0.6 then 0.85 else 0.15 end, srcs[1 + floor(random() * array_length(srcs, 1))::int],
                  extract(hour from q.at at time zone tz)::int * 60, d + 14 + floor(random() * 21)::int);
        end if;
      elsif q.name = 'NEW' then
        v_nm := 'Walk-in';
      end if;

      -- the visit: booking/walk-in on the calendar + its ticket
      insert into rs_busy values (tsel, st, st + make_interval(mins => dur + 5));
      n_tk := n_tk + 1; n_ap := n_ap + 1;
      tid := pg_temp.rs_id('5cb60000', n_tk);
      -- people not (yet) regulars: tip + card picked for this visit
      v_tip := case when random() < 0.06 then 0 else 0.14 + random() * 0.1 end; v_card := 0.6;
      v_brand := brands[1 + floor(random() * 8)::int]; v_last4 := lpad(floor(random() * 10000)::int::text, 4, '0');
      if q.cid is not null then
        select r.tip, r.card_p, r.brand, r.last4 into v_tip, v_card, v_brand, v_last4 from rs_pool r where r.cid = q.cid;
      end if;
      sub_m := pg_temp.rs_ticket(tid, 1000000 + n_tk, st, v_cid, v_nm, techs[tsel], q.svcs, v_tip,
        random() < v_card and q.pay_card is null, v_brand, v_last4,
        st + make_interval(mins => dur) > now(), taker, q.sell_card, q.sell_cents, q.pay_card);
      insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status, source, ticket_id,
                                       arrived_at, seat_reason, created_by, created_at, updated_at)
      values (pg_temp.rs_id('5cb70000', n_ap), sid, v_cid, v_nm, techs[tsel], st, st + make_interval(mins => dur),
              (select jsonb_agg(jsonb_build_object('serviceId', s.id, 'name', s.name, 'minutes', s.minutes, 'cents', s.cents)) from rs_svc s where s.sort = any (q.svcs)),
              case when st + make_interval(mins => dur) > now() then 'arrived' else 'done' end,
              case when q.booked then q.src else (case when q.src = 'kiosk' then 'kiosk' else 'walk_in' end) end, tid,
              case when q.booked then st - make_interval(mins => floor(random() * 10)::int) else q.at end,
              case when q.booked then null when q.tech is not null and tsel = q.tech then 'client asked' when st - q.at < interval '3 minutes' then 'free now' else 'next in turn' end,
              desk,
              case when q.booked then st - make_interval(days => case when q.src = 'desk' then 14 + floor(random() * 14)::int else 1 + floor(random() * 9)::int end) else q.at end,
              st + make_interval(mins => dur));
      if q.cid is not null then
        update rs_pool set next_due = d + cadence + floor(random() * 7)::int - 2 where cid = q.cid;
      end if;
    end loop;

    -- clock in/out: techs (in before opening or before their first client, out after the last one), front desk, manager
    for i in 1..nt loop
      continue when not exists (select 1 from rs_work where tech = i);
      first_in := open_at - make_interval(mins => 3 + floor(random() * 15)::int);
      select max(e) into last_out from rs_busy where tech = i;
      last_out := greatest(coalesce(last_out, close_at - interval '1 hour'), close_at - interval '20 minutes') + make_interval(mins => 4 + floor(random() * 12)::int);
      if first_in < now() then
        insert into public.clock_events (salon_id, membership_id, kind, source, at) values (sid, techs[i], 'in', 'pin', first_in);
        if last_out < now() then insert into public.clock_events (salon_id, membership_id, kind, source, at) values (sid, techs[i], 'out', 'pin', last_out); end if;
      end if;
    end loop;
    if wd <> 1 and open_at - interval '15 minutes' < now() then
      insert into public.clock_events (salon_id, membership_id, kind, source, at) values (sid, desk, 'in', 'pin', open_at - make_interval(mins => 10 + floor(random() * 8)::int));
      if close_at + interval '25 minutes' < now() then
        insert into public.clock_events (salon_id, membership_id, kind, source, at) values (sid, desk, 'out', 'pin', close_at + make_interval(mins => 12 + floor(random() * 12)::int));
      end if;
    end if;
    if wd <> 0 and open_at < now() then
      insert into public.clock_events (salon_id, membership_id, kind, source, at)
      values (sid, mgr, 'in', 'pin', open_at + case when wd = 1 then interval '-12 minutes' else interval '25 minutes' end + make_interval(mins => floor(random() * 10)::int));
      if close_at + interval '40 minutes' < now() then
        insert into public.clock_events (salon_id, membership_id, kind, source, at)
        values (sid, mgr, 'out', 'pin', close_at + case when wd = 1 then interval '20 minutes' else interval '-60 minutes' end + make_interval(mins => floor(random() * 15)::int));
      end if;
    end if;
  end loop;

  -- ======================= 5. ticket numbers in time order for the whole salon =======================
  update public.tickets set number = number + 5000000 where salon_id = sid;
  update public.tickets t set number = 1000 + x.rn
  from (select id, row_number() over (order by created_at, id) rn from public.tickets where salon_id = sid) x where t.id = x.id;
  insert into public.ticket_counters (salon_id, last) values (sid, (select max(number) from public.tickets where salon_id = sid))
  on conflict (salon_id) do update set last = excluded.last;

  -- ======================= 6. close every past day (drawer counted, $150 left in it, card total = Stripe) =======================
  select pg_get_functiondef('public.day_summary(uuid,date)'::regprocedure) into fdef;
  fdef := replace(fdef, 'FUNCTION public.day_summary(', 'FUNCTION pg_temp.rs_day_summary(');
  fdef := regexp_replace(fdef, 'if not public\._is_desk\(p_salon\) then raise exception ''not allowed''; end if;', '');
  if fdef like '%_is_desk%' then raise exception 'day_summary changed: update this file'; end if;
  execute fdef;
  for d in select distinct (t.paid_at at time zone tz)::date from public.tickets t
           where t.salon_id = sid and t.status = 'paid' and (t.paid_at at time zone tz)::date < today order by 1 loop
    sm := pg_temp.rs_day_summary(sid, d);
    v_exp := (sm->'cash'->>'expected_cents')::bigint;
    diff := case when random() < 0.9 then 0 else (array[-300, -200, -100, -100, 100, 200])[1 + floor(random() * 6)::int] end;
    reason := case diff when 0 then '' when -100 then 'Gave $1 too much change' when -200 then 'Short $2, could not find it'
                        when -300 then 'Gave wrong change on a cash ticket' else 'Client left extra, said keep it' end;
    counted := v_exp + diff;
    rest := counted; cnt := '{}';
    foreach bill in array array[100, 50, 20, 10, 5, 1] loop
      nb := floor(rest / (bill * 100))::int;
      if bill = 100 then nb := least(nb, 2); elsif bill = 50 then nb := least(nb, 3); end if;
      cnt := cnt || jsonb_build_object(bill::text, nb);
      rest := rest - nb * bill * 100;
    end loop;
    cnt := cnt || jsonb_build_object('coins', rest);
    wd := extract(dow from d)::int;
    closer := case when wd = 0 then owner else mgr end;
    select closes into h from public.salon_hours where salon_id = sid and weekday = wd;
    insert into public.day_closes (salon_id, day, start_cents, cash_expected_cents, cash_counted_cents, counts, diff_reason, cash_removed_cents,
      card_recorded_cents, card_stripe_cents, left_open, summary, closed_by, closed_at)
    values (sid, d, (sm->'cash'->>'start_cents')::bigint, v_exp, counted, cnt, reason,
      greatest(counted - (select drawer_start_cents from public.salons where id = sid), 0),
      (sm->>'card_cents')::bigint, (sm->>'card_cents')::bigint, '[]', sm, closer,
      ((d + h.closes) at time zone tz) + make_interval(mins => 15 + floor(random() * 30)::int));
    insert into public.audit_log (salon_id, person_id, action, detail, at)
    select sid, m.person_id, 'day.closed', jsonb_build_object('day', d, 'expected_cents', v_exp, 'counted_cents', counted, 'diff_cents', diff, 'by', closer),
           ((d + h.closes) at time zone tz) + interval '40 minutes'
    from public.memberships m where m.id = closer;
  end loop;

  raise notice 'Real salon days: % tickets, % bookings/walk-ins (% walked out, % no-shows), % new clients, % techs, % days',
    n_tk, n_ap, walked, noshow, n_cl, nt, days + 1;
end $$;

-- Gift card codes to type at checkout:
select public._gift_pretty(b || public._gift_check(b)) as gift_code, public._gift_balance(g.id) as balance_cents, g.status
from unnest(array['LQTUTESTCARDX25', 'LQTUTESTCARDX55', 'LQTUTESTCARDX99']) b
join public.gift_cards g on g.code_hash = public._gift_hash(b || public._gift_check(b));

-- Check: last 7 days per tech = the payout sheet's Tickets + Services for those 7 days.
select m.display_name as tech, count(distinct x.ticket_id) as tickets, coalesce(sum(x.amount_cents), 0) / 100.0 as services_usd,
       min(x.number) as first_ticket, max(x.number) as last_ticket
from public.memberships m
left join (select l.staff_id, l.ticket_id, l.amount_cents, t.number from public.ticket_lines l join public.tickets t on t.id = l.ticket_id
           where l.kind = 'service' and t.status = 'paid' and t.paid_at >= ((now() at time zone 'America/Los_Angeles')::date - 6)::timestamp at time zone 'America/Los_Angeles') x on x.staff_id = m.id
where m.salon_id = '7e570000-0000-4000-8000-000000000001' and m.role = 'tech' and m.archived_at is null
group by 1 order by 2 desc;
