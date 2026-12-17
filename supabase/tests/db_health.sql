-- Founder Admin → Database health: admins only.
begin;
do $$ declare u uuid := gen_random_uuid(); r jsonb; ok boolean := false;
begin
  insert into auth.users (id, email) values (u, 'dbh-' || u || '@test.local');
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  begin perform public.admin_db_health(); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: non-admin read database health'; end if;
  insert into public.platform_admins (auth_user_id, note) values (u, 'Admin test');
  r := public.admin_db_health();
  if (r->>'db_bytes')::bigint <= 0 or (r->>'max_connections')::int <= 0 then raise exception 'FAIL: health numbers missing %', r; end if;
  if jsonb_array_length(r->'history') < 1 then raise exception 'FAIL: no size history row'; end if;
  raise notice 'db_health ok';
end $$;
rollback;
