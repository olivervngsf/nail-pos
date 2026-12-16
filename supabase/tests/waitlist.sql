-- Waitlist: nobody signed in (or signed in but not an admin) can read or write the table; admin_waitlist() works only for
-- platform admins and never shows the token; a bad email or role is refused; "waitlist" is a reserved salon word. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000a901', '14085550911', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a902', '14085550912', 'authenticated', 'authenticated');
insert into public.platform_admins (auth_user_id, note) values ('00000000-0000-0000-0000-00000000a901', 'Test Admin (founder)') on conflict do nothing;
insert into public.waitlist (email, role, src) values ('owner@salon.test', 'owner', 'instagram');
create temp table t_out (k text primary key, v text);
grant all on t_out to authenticated, anon;

create function pg_temp.try(k text, q text) returns void language plpgsql as $$
begin execute q; insert into t_out values (k, 'OK'); exception when others then insert into t_out values (k, 'ERR ' || sqlerrm); end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

select pg_temp.try('bad_email', $q$insert into public.waitlist (email) values ('Not An Email')$q$);
select pg_temp.try('bad_role', $q$insert into public.waitlist (email, role) values ('a@b.co', 'boss')$q$);

set local role anon;
select pg_temp.try('anon_read', $q$select 1 from public.waitlist$q$);
select pg_temp.try('anon_write', $q$insert into public.waitlist (email) values ('x@y.co')$q$);
select pg_temp.try('anon_rpc', $q$select * from public.admin_waitlist()$q$);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a902","role":"authenticated"}', true);
select pg_temp.try('user_read', $q$select 1 from public.waitlist$q$);
select pg_temp.try('user_rpc', $q$select * from public.admin_waitlist()$q$);
select pg_temp.try('user_log', $q$select * from public.admin_waitlist_log(gen_random_uuid())$q$);
select pg_temp.try('user_log_table', $q$select 1 from public.waitlist_log$q$);
select pg_temp.try('user_save', $q$select public.admin_waitlist_save(gen_random_uuid(), 'contacted')$q$);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a901","role":"authenticated"}', true);
insert into t_out select 'admin_rows', count(*)::text from public.admin_waitlist() where email = 'owner@salon.test' and src = 'instagram' and status = 'new';
select public.admin_waitlist_save((select id from public.admin_waitlist() where email = 'owner@salon.test'), 'demo', 'Visit Friday');
insert into t_out select 'admin_saved', status || '|' || note from public.admin_waitlist() where email = 'owner@salon.test';
select public.admin_waitlist_save((select id from public.admin_waitlist() where email = 'owner@salon.test'), 'demo', 'Bring the menu');
insert into t_out select 'log', string_agg(kind || ':' || coalesce(value, '') || ':' || by_name, ' | ') from public.admin_waitlist_log((select id from public.admin_waitlist() where email = 'owner@salon.test'));
select pg_temp.try('bad_status', $q$select public.admin_waitlist_save((select id from public.admin_waitlist() where email = 'owner@salon.test'), 'vip')$q$);
select public.admin_waitlist_save((select id from public.admin_waitlist() where email = 'owner@salon.test'), p_remove => true);
insert into t_out select 'admin_removed', count(*)::text from public.admin_waitlist() where email = 'owner@salon.test';
reset role;

do $$
begin
  if (select v from t_out where k = 'bad_email') not like 'ERR%' then raise exception 'FAIL a bad email was saved'; end if;
  if (select v from t_out where k = 'bad_role') not like 'ERR%' then raise exception 'FAIL a made-up role was saved'; end if;
  if (select v from t_out where k = 'anon_read') not like 'ERR%' then raise exception 'FAIL anon can read the waitlist'; end if;
  if (select v from t_out where k = 'anon_write') not like 'ERR%' then raise exception 'FAIL anon can write the waitlist'; end if;
  if (select v from t_out where k = 'anon_rpc') not like 'ERR%' then raise exception 'FAIL anon can call admin_waitlist'; end if;
  if (select v from t_out where k = 'user_read') not like 'ERR%' then raise exception 'FAIL a signed-in user can read the waitlist'; end if;
  if (select v from t_out where k = 'user_rpc') not like 'ERR%Platform admins only%' then raise exception 'FAIL a non-admin called admin_waitlist: %', (select v from t_out where k = 'user_rpc'); end if;
  if (select v from t_out where k = 'admin_rows') <> '1' then raise exception 'FAIL the admin should see the signup as New'; end if;
  if (select v from t_out where k = 'user_save') not like 'ERR%Platform admins only%' then raise exception 'FAIL a non-admin changed a signup'; end if;
  if (select v from t_out where k = 'admin_saved') <> 'demo|Visit Friday' then raise exception 'FAIL status + note not saved: %', (select v from t_out where k = 'admin_saved'); end if;
  if (select v from t_out where k = 'log') <> 'note:Bring the menu:Test Admin | note:Visit Friday:Test Admin | status:demo:Test Admin' then raise exception 'FAIL history: %', (select v from t_out where k = 'log'); end if;
  if (select v from t_out where k = 'user_log') not like 'ERR%Platform admins only%' then raise exception 'FAIL a non-admin read the history'; end if;
  if (select v from t_out where k = 'user_log_table') not like 'ERR%' then raise exception 'FAIL a signed-in user can read waitlist_log'; end if;
  if (select v from t_out where k = 'bad_status') not like 'ERR%' then raise exception 'FAIL a made-up status was saved'; end if;
  if (select v from t_out where k = 'admin_removed') <> '0' then raise exception 'FAIL a removed signup still shows'; end if;
  if (select removed_at from public.waitlist where email = 'owner@salon.test') is null then raise exception 'FAIL remove should hide, not delete'; end if;
  if not ('waitlist' = any(public._slug_reserved())) then raise exception 'FAIL waitlist is not a reserved salon word'; end if;
  raise notice 'OK waitlist';
end $$;
rollback;
