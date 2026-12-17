-- LOAD TEST CLEAN-UP: removes the 50 fake "Load Test" salons, their 400 sign-ins and everything they made.
-- TEST PROJECT ONLY. Paste in Supabase → SQL editor → Run. Takes ~1–2 min.
begin;
set local statement_timeout = '30min';
do $$ begin
  if exists (select 1 from public.salons where name = 'Lotus Demo Nails') then
    raise exception 'This looks like the LIVE database (Lotus Demo Nails is here). Stopped: run this on the TEST project only.';
  end if;
end $$;

-- Wipe the 50 load-test salons (every table with a salon_id, retried until foreign keys let go).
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

commit;
select count(*) as load_salons_left from public.salons where slug like 'load-%';
