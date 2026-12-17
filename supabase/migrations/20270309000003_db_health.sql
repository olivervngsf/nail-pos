-- Founder Admin → Speed → Database health (Dec 17, Oliver: "predict and alert when things go wrong").
-- Disk, connections and growth, read from Postgres itself. One size row per day keeps the growth line.
-- CPU and the bill are not readable from SQL: Supabase's own usage alerts cover those (see Speed fix list → Database cost).
create table public.db_health_log (
  day date primary key,
  db_bytes bigint not null,
  at timestamptz not null default now()
);
alter table public.db_health_log enable row level security;

create or replace function public.admin_db_health()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare b bigint := pg_database_size(current_database()); out jsonb;
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.db_health_log (day, db_bytes) values (current_date, b)
    on conflict (day) do update set db_bytes = greatest(public.db_health_log.db_bytes, excluded.db_bytes), at = now();
  select jsonb_build_object(
    'db_bytes', b,
    'connections', (select count(*) from pg_stat_activity where backend_type = 'client backend'),
    'max_connections', current_setting('max_connections')::int,
    'salons', (select count(*) from public.salons where archived_at is null),
    'logins', (select count(*) from auth.users),
    'tables', coalesce((select jsonb_agg(jsonb_build_object('name', t.relname, 'bytes', t.b) order by t.b desc) from (
        select c.relname, pg_total_relation_size(c.oid) as b from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' order by 2 desc limit 6) t), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('day', h.day, 'bytes', h.db_bytes) order by h.day)
      from public.db_health_log h where h.day > current_date - 90), '[]'::jsonb)
  ) into out;
  return out;
end $$;
revoke all on function public.admin_db_health() from public, anon;
grant execute on function public.admin_db_health() to authenticated;
