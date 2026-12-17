-- LOAD TEST SEED: 50 fake salons "Load Test 01" … "Load Test 50". TEST PROJECT ONLY (nail-pos-test, eoamccaeovuahveytbnr).
-- Never run on live. Paste in Supabase → SQL editor → Run. Takes ~1–3 min. Safe to re-run (wipes + rebuilds only these 50).
-- Remove everything with loadtest/remove_50_salons.sql.
--
-- Each salon: 8 people (1 owner, 1 front desk, 6 techs), 20 services, 600 clients, 90 days of paid tickets
-- (~30 a day, busier Fri/Sat) with their bookings, and bookings for the next 14 days.
-- Total ≈ 400 sign-ins, 30k clients, ~135k tickets, ~135k payments, ~150k bookings.
-- Sign-ins (email + password, used only by the load script): lt01-owner@load.polishos.test, lt01-desk@…, lt01-tech1@… tech6.
-- Password for all: LoadTest-50-Salons!   PIN for all: 123456.

begin;
set local statement_timeout = '30min';

do $$ begin
  if exists (select 1 from public.salons where name = 'Lotus Demo Nails') then
    raise exception 'This looks like the LIVE database (Lotus Demo Nails is here). Stopped: run this on the TEST project only.';
  end if;
end $$;

-- 0. Wipe any earlier run (every table with a salon_id, retried until foreign keys let go).
do $$
declare ids uuid[] := array(select md5('lt-salon-' || s)::uuid from generate_series(1, 50) s); r record; pass int; left_ int;
begin
  for pass in 1..6 loop
    left_ := 0;
    for r in select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
             where c.table_schema = 'public' and c.column_name = 'salon_id' and t.table_type = 'BASE TABLE' loop
      begin
        execute format('delete from public.%I where salon_id = any($1)', r.table_name) using ids;
      exception when foreign_key_violation then left_ := left_ + 1;
      end;
    end loop;
    exit when left_ = 0;
  end loop;
  delete from public.salons where id = any(ids);
  delete from public.people where email like '%@load.polishos.test';
  delete from auth.identities where email like '%@load.polishos.test';
  delete from auth.users where email like '%@load.polishos.test';
end $$;

-- Work tables (plain tables: the SQL editor does not keep temp tables between statements). Dropped at the end.
drop table if exists public.lt_menu, public.lt_who, public.lt_v;

-- Bulk insert without the per-row side effects (live bell, loyalty, ticket numbers…). Turned back on at the end.
alter table public.salons disable trigger user;
alter table public.clients disable trigger user;
alter table public.memberships disable trigger user;
alter table public.tickets disable trigger user;
alter table public.ticket_lines disable trigger user;
alter table public.payments disable trigger user;
alter table public.appointments disable trigger user;

-- 1. Salons + hours + menu
insert into public.salons (id, name, phone, address, state, setup_step, setup_step_at, time_zone, slug)
select md5('lt-salon-' || s)::uuid, 'Load Test ' || lpad(s::text, 2, '0'), '+1408555' || lpad(s::text, 4, '0'),
       (100 + s) || ' Test St, San Jose, CA 95112', 'CA', 9, now(), 'America/Los_Angeles', 'load-' || lpad(s::text, 2, '0')
from generate_series(1, 50) s;

insert into public.salon_hours (salon_id, weekday, is_open, opens, closes)
select md5('lt-salon-' || s)::uuid, d, true, '09:00', '19:00' from generate_series(1, 50) s, generate_series(0, 6) d;

create table public.lt_menu (n int, category text, name text, minutes int, cents int);
insert into lt_menu values
 (1,'Pedicures','Regular spa pedicure',45,3800),(2,'Pedicures','Deluxe spa pedicure',50,4800),(3,'Pedicures','Collagen spa pedicure',60,6800),
 (4,'Manicures','Regular manicure',30,3000),(5,'Manicures','Manicure & pedicure',75,6500),(6,'Gel color','Gel color change - hands',30,3000),
 (7,'Gel color','Gel color manicure',45,4500),(8,'Gel color','Gel color pedicure',60,5300),(9,'Gel color','Gel manicure & gel pedicure',100,9800),
 (10,'Add-ons','French tip',10,700),(11,'Add-ons','Polish change - hands',15,1700),(12,'Enhancements','Acrylic full set',75,4800),
 (13,'Enhancements','Acrylic fill-in',45,3800),(14,'Enhancements','Pink and white - full set',90,7000),(15,'Enhancements','Builder gel',75,6800),
 (16,'Dipping','Dipping powder - no tips',60,4800),(17,'Dipping','Dipping powder with tips',75,5800),(18,'Waxing','Eyebrows',15,1200),
 (19,'Waxing','Full face',30,4500),(20,'Kids','Kids mani & pedi',40,3500);
insert into public.services (id, salon_id, category, name, minutes, price_cents, sort, price_from, online)
select md5('lt-svc-' || s || '-' || m.n)::uuid, md5('lt-salon-' || s)::uuid, m.category, m.name, m.minutes, m.cents, m.n, false, true
from generate_series(1, 50) s, lt_menu m;

-- 2. People: auth sign-in (email + password) → people → membership
create table public.lt_who (s int, k int, tag text, role text, uid uuid, pid uuid, mid uuid, email text, name text, phone text);
insert into lt_who
select s, k, case k when 1 then 'owner' when 2 then 'desk' else 'tech' || (k - 2) end,
       case k when 1 then 'owner' when 2 then 'front_desk' else 'tech' end,
       md5('lt-u-' || s || '-' || k)::uuid, md5('lt-p-' || s || '-' || k)::uuid, md5('lt-m-' || s || '-' || k)::uuid,
       null, null, '+1556' || lpad(s::text, 2, '0') || lpad(k::text, 5, '0')
from generate_series(1, 50) s, generate_series(1, 8) k;
update lt_who set email = 'lt' || lpad(s::text, 2, '0') || '-' || tag || '@load.polishos.test',
                  name = (array['Lan','Hanh','Linh','Kim','Tuan','Vy','Thao','My'])[k] || ' ' || lpad(s::text, 2, '0');

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
select '00000000-0000-0000-0000-000000000000', w.uid, 'authenticated', 'authenticated', w.email, h.pw, now(),
       '{"provider":"email","providers":["email"]}', jsonb_build_object('name', w.name), now(), now(), '', '', '', '', '', '', '', ''
from lt_who w, (select extensions.crypt('LoadTest-50-Salons!', extensions.gen_salt('bf', 10)) pw) h;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), uid, uid::text, 'email', jsonb_build_object('sub', uid::text, 'email', email, 'email_verified', true), now(), now(), now()
from lt_who;

insert into public.people (id, auth_user_id, phone, email, name, language)
select pid, uid, phone, email, name, 'en' from lt_who;

insert into public.memberships (id, salon_id, person_id, display_name, phone, email, role, pay_type, commission_pct, hourly_cents, check_pct, language, pin_hash, pin_len)
select w.mid, md5('lt-salon-' || w.s)::uuid, w.pid, w.name, w.phone, w.email, w.role::public.member_role,
       case when w.k = 1 then null when w.k = 2 then 'hourly' else 'commission' end::public.pay_type,
       case when w.k > 2 then 60 end, case when w.k = 2 then 1600 end, 100, 'en', h.pin, 6
from lt_who w, (select extensions.crypt('123456', extensions.gen_salt('bf')) pin) h;

-- 3. Clients (600 per salon)
insert into public.clients (id, salon_id, phone, name, number, texts_ok, usual_staff, created_at)
select md5('lt-c-' || s || '-' || n)::uuid, md5('lt-salon-' || s)::uuid, '+1555' || lpad(s::text, 2, '0') || lpad(n::text, 5, '0'),
       (array['Jennifer','Ashley','Tiffany','Vanessa','Crystal','Jasmine','Monica','Erica','Kelly','Ngoc','Yen','Priya','Sofia','Chloe','Mia'])[1 + n % 15]
         || ' ' || (array['Nguyen','Tran','Le','Pham','Smith','Garcia','Lee','Kim','Patel','Lopez'])[1 + (n / 15) % 10],
       10000 + n, n % 3 = 0, md5('lt-m-' || s || '-' || (3 + n % 6))::uuid, now() - interval '120 days'
from generate_series(1, 50) s, generate_series(1, 600) n;

-- 4. 90 days of visits: ticket + service line + tip + payment + its booking
create table public.lt_v as
select s, d, j, cnt,
       ((current_date - d)::timestamp + time '09:00' + make_interval(mins => (j - 1) * 600 / cnt)) at time zone 'America/Los_Angeles' as at,
       3 + (j + d) % 6 as tech, 1 + (s * 7 + j * 13 + d) % 20 as svc, 1 + (j * 37 + d * 11 + s) % 600 as cli, (j + d) % 3 = 0 as cash
from generate_series(1, 50) s, generate_series(0, 90) d,
     lateral (select case extract(dow from current_date - d) when 5 then 45 when 6 then 45 when 1 then 18 when 0 then 22 else 28 end cnt) c,
     lateral generate_series(1, c.cnt) j;
delete from lt_v where at > now() - interval '45 minutes';
alter table lt_v add column tid uuid, add column num int, add column cents int, add column minutes int, add column tip int;
update lt_v v set tid = md5('lt-t-' || v.s || '-' || v.d || '-' || v.j)::uuid, cents = m.cents, minutes = m.minutes, tip = round(m.cents * 0.18)
from lt_menu m where m.n = v.svc;
update lt_v v set num = x.num from (select s, d, j, 1000 + row_number() over (partition by s order by at) num from lt_v) x
where x.s = v.s and x.d = v.d and x.j = v.j;

insert into public.tickets (id, salon_id, number, client_id, client_name, status, subtotal_cents, discount_cents, tip_cents, total_cents, gift_cents,
  opened_by, paid_by, created_at, updated_at, paid_at)
select v.tid, md5('lt-salon-' || v.s)::uuid, v.num, md5('lt-c-' || v.s || '-' || v.cli)::uuid, '', 'paid', v.cents, 0, v.tip, v.cents + v.tip, 0,
       md5('lt-m-' || v.s || '-2')::uuid, md5('lt-m-' || v.s || '-2')::uuid, v.at, v.at + make_interval(mins => v.minutes + 3), v.at + make_interval(mins => v.minutes + 3)
from lt_v v;

insert into public.ticket_lines (id, salon_id, ticket_id, kind, service_id, staff_id, name, minutes, amount_cents, price_from, sort)
select md5('lt-l-' || v.tid)::uuid, md5('lt-salon-' || v.s)::uuid, v.tid, 'service', md5('lt-svc-' || v.s || '-' || v.svc)::uuid,
       md5('lt-m-' || v.s || '-' || v.tech)::uuid, m.name, v.minutes, v.cents, false, 1
from lt_v v join lt_menu m on m.n = v.svc;
insert into public.ticket_lines (id, salon_id, ticket_id, kind, staff_id, name, amount_cents, sort)
select md5('lt-tip-' || v.tid)::uuid, md5('lt-salon-' || v.s)::uuid, v.tid, 'tip', md5('lt-m-' || v.s || '-' || v.tech)::uuid,
       case when v.cash then 'Tip' else 'Card tip' end, v.tip, 1000
from lt_v v;

insert into public.payments (id, salon_id, ticket_id, method, amount_cents, tip_cents, fee_cents, given_cents, change_cents, status, taken_by, at,
  stripe_payment_intent, card_brand, card_last4)
select md5('lt-pay-' || v.tid)::uuid, md5('lt-salon-' || v.s)::uuid, v.tid, case when v.cash then 'cash' else 'card_reader' end,
       v.cents + v.tip, v.tip, case when v.cash then 0 else round((v.cents + v.tip) * 0.027) + 5 end,
       case when v.cash then ceil((v.cents + v.tip) / 2000.0) * 2000 end, case when v.cash then ceil((v.cents + v.tip) / 2000.0) * 2000 - (v.cents + v.tip) end,
       'paid', md5('lt-m-' || v.s || '-2')::uuid, v.at + make_interval(mins => v.minutes + 3),
       case when not v.cash then 'pi_load_' || replace(v.tid::text, '-', '') end, case when not v.cash then 'visa' end, case when not v.cash then '4242' end
from lt_v v;

insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status, source, ticket_id, created_at, updated_at, arrived_at)
select md5('lt-a-' || v.tid)::uuid, md5('lt-salon-' || v.s)::uuid, md5('lt-c-' || v.s || '-' || v.cli)::uuid, '', md5('lt-m-' || v.s || '-' || v.tech)::uuid,
       v.at, v.at + make_interval(mins => v.minutes), jsonb_build_array(jsonb_build_object('serviceId', md5('lt-svc-' || v.s || '-' || v.svc)::uuid, 'name', m.name, 'minutes', v.minutes, 'cents', v.cents)),
       'done', (array['walk_in','phone','web','desk'])[1 + v.j % 4], v.tid, v.at - interval '2 days', v.at, v.at
from lt_v v join lt_menu m on m.n = v.svc;

insert into public.ticket_counters (salon_id, last)
select md5('lt-salon-' || s)::uuid, max(num) from lt_v group by s
on conflict (salon_id) do update set last = excluded.last;

-- 5. Bookings still to come: rest of today + next 14 days (~20 a day per salon)
insert into public.appointments (id, salon_id, client_id, client_name, staff_id, start_at, end_at, services, status, source, created_at, updated_at)
select md5('lt-f-' || s || '-' || d || '-' || j)::uuid, md5('lt-salon-' || s)::uuid, md5('lt-c-' || s || '-' || (1 + (j * 41 + d * 7) % 600))::uuid, '',
       md5('lt-m-' || s || '-' || (3 + j % 6))::uuid, st, st + make_interval(mins => m.minutes),
       jsonb_build_array(jsonb_build_object('serviceId', md5('lt-svc-' || s || '-' || m.n)::uuid, 'name', m.name, 'minutes', m.minutes, 'cents', m.cents)),
       case when j % 3 = 0 then 'confirmed' else 'booked' end, (array['phone','web','desk'])[1 + j % 3], now(), now()
from generate_series(1, 50) s, generate_series(0, 14) d, generate_series(1, 20) j,
     lateral (select ((current_date + d)::timestamp + time '09:00' + make_interval(mins => (j - 1) * 30)) at time zone 'America/Los_Angeles' st) t,
     lateral (select * from lt_menu where n = 1 + (j + d) % 20) m
where st > now();

alter table public.salons enable trigger user;
alter table public.clients enable trigger user;
alter table public.memberships enable trigger user;
alter table public.tickets enable trigger user;
alter table public.ticket_lines enable trigger user;
alter table public.payments enable trigger user;
alter table public.appointments enable trigger user;

drop table if exists public.lt_menu, public.lt_who, public.lt_v;
analyze public.tickets; analyze public.ticket_lines; analyze public.payments; analyze public.appointments; analyze public.clients;
commit;

select (select count(*) from public.salons where slug like 'load-%') salons,
       (select count(*) from public.memberships m join public.salons s on s.id = m.salon_id where s.slug like 'load-%') people,
       (select count(*) from public.tickets t join public.salons s on s.id = t.salon_id where s.slug like 'load-%') tickets,
       (select count(*) from public.appointments a join public.salons s on s.id = a.salon_id where s.slug like 'load-%') bookings;
