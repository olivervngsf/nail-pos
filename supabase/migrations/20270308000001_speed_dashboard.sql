-- Founder Admin → Speed (Oliver, Dec 17): two dashboards, never mixed.
-- 1) Live: every signed-in screen sends the time of its own server calls every 5 min (speed_report). Name + ms only,
--    no screen content, no names. Admins read it with admin_speed(from, to): typical / slow 1 in 20 / slowest 1 in 100,
--    per job, per salon, trend, busiest hour.
-- 2) Load tests: each run of "Load test (test database)" saves its summary (speed_runs) through /api/admin/speed-runs
--    (server key only). admin_speed returns the last runs too.
-- Tables are server only (RLS on, no policies). Samples older than 90 days are dropped as new ones arrive.

create table public.speed_samples (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  salon_id uuid references public.salons(id) on delete set null,
  fn text not null,
  n int not null,
  errors int not null default 0,
  ms int[] not null
);
create index speed_samples_at on public.speed_samples (at);
alter table public.speed_samples enable row level security;

create table public.speed_runs (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  name text not null,
  source text not null default 'loadtest',
  capacity int,
  summary jsonb not null default '{}'::jsonb
);
create index speed_runs_at on public.speed_runs (at desc);
alter table public.speed_runs enable row level security;

create function public.speed_report(p_salon uuid, p_jobs jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare j jsonb; arr int[]; n int := 0; s uuid := p_salon;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if jsonb_typeof(p_jobs) <> 'array' or jsonb_array_length(p_jobs) > 80 then return 0; end if;
  if s is not null and not public.is_member(s) then s := null; end if;
  for j in select * from jsonb_array_elements(p_jobs) loop
    if coalesce(j->>'fn', '') !~ '^[a-z0-9_]{1,60}$' or jsonb_typeof(j->'ms') <> 'array' then continue; end if;
    select array_agg(least(greatest(v::int, 0), 120000)) into arr
      from (select value::text as v from jsonb_array_elements(j->'ms') limit 200) x where v ~ '^[0-9]{1,6}$';
    if arr is null then continue; end if;
    insert into public.speed_samples (salon_id, fn, n, errors, ms)
      values (s, j->>'fn', cardinality(arr), least(greatest(coalesce((j->>'errors')::int, 0), 0), 500), arr);
    n := n + 1;
  end loop;
  if random() < 0.01 then delete from public.speed_samples where at < now() - interval '90 days'; end if;
  return n;
end $$;
revoke all on function public.speed_report(uuid, jsonb) from public, anon;
grant execute on function public.speed_report(uuid, jsonb) to authenticated;

-- Bucket: up to 3 hours = 5 min, up to 3 days = 1 hour, longer = 1 day (salon time: Los Angeles).
create function public.admin_speed(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare step interval; t0 timestamptz := least(p_from, p_to); t1 timestamptz := greatest(p_from, p_to);
begin
  if not public.is_platform_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  step := case when t1 - t0 <= interval '3 hours' then interval '5 minutes' when t1 - t0 <= interval '3 days' then interval '1 hour' else interval '1 day' end;
  return jsonb_build_object(
    'from', t0, 'to', t1, 'step_min', extract(epoch from step)::int / 60,
    'total', (select jsonb_build_object('n', count(*), 'p50', percentile_disc(0.5) within group (order by v),
        'p95', percentile_disc(0.95) within group (order by v), 'p99', percentile_disc(0.99) within group (order by v),
        'errors', (select coalesce(sum(errors), 0) from public.speed_samples where at >= t0 and at < t1),
        'calls', (select coalesce(sum(n), 0) from public.speed_samples where at >= t0 and at < t1),
        'salons', (select count(distinct salon_id) from public.speed_samples where at >= t0 and at < t1))
      from public.speed_samples s, unnest(s.ms) v where s.at >= t0 and s.at < t1),
    'series', coalesce((select jsonb_agg(x order by x.t) from (
      select date_bin(step, s.at, t0) as t, percentile_disc(0.5) within group (order by v) as p50,
        percentile_disc(0.95) within group (order by v) as p95, percentile_disc(0.99) within group (order by v) as p99, count(*) as n
      from public.speed_samples s, unnest(s.ms) v where s.at >= t0 and s.at < t1 group by 1) x), '[]'::jsonb),
    'jobs', coalesce((select jsonb_agg(x order by x.p95 desc) from (
      select s.fn, sum(s.n) as n, sum(s.errors) as errors,
        (select percentile_disc(0.5) within group (order by v) from public.speed_samples z, unnest(z.ms) v where z.fn = s.fn and z.at >= t0 and z.at < t1) as p50,
        (select percentile_disc(0.95) within group (order by v) from public.speed_samples z, unnest(z.ms) v where z.fn = s.fn and z.at >= t0 and z.at < t1) as p95
      from public.speed_samples s where s.at >= t0 and s.at < t1 group by s.fn) x), '[]'::jsonb),
    'salons', coalesce((select jsonb_agg(x order by x.p95 desc) from (
      select s.salon_id as id, coalesce(sa.name, 'No salon') as name, sum(s.n) as n, sum(s.errors) as errors,
        (select percentile_disc(0.95) within group (order by v) from public.speed_samples z, unnest(z.ms) v
          where z.salon_id is not distinct from s.salon_id and z.at >= t0 and z.at < t1) as p95
      from public.speed_samples s left join public.salons sa on sa.id = s.salon_id
      where s.at >= t0 and s.at < t1 group by s.salon_id, sa.name limit 50) x), '[]'::jsonb),
    'busiest', (select jsonb_build_object('at', x.h, 'salons', x.c) from (
      select date_trunc('hour', s.at) as h, count(distinct s.salon_id) as c from public.speed_samples s
      where s.at >= t0 and s.at < t1 and s.salon_id is not null group by 1 order by 2 desc, 1 desc limit 1) x),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.at, 'name', r.name, 'capacity', r.capacity, 'summary', r.summary) order by r.at desc)
      from (select * from public.speed_runs order by at desc limit 30) r), '[]'::jsonb)
  );
end $$;
revoke all on function public.admin_speed(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_speed(timestamptz, timestamptz) to authenticated;
