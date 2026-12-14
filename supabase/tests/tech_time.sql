-- Tech phone 2/5 · time: adding a service on the phone makes Kim's booking longer by its minutes, removing it takes them
-- off, tech_set_end nudges her own booking (never before now, not Lan's), a custom name needs 2+ letters, tech_ticket
-- shows line minutes + the booking + the next client. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fe01', '14085556001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fe02', '14085556002', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000fe03', '14085556003', 'authenticated', 'authenticated');
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon;
insert into public.platform_admins (auth_user_id) select id from auth.users where id::text like '%fe0_' on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000091a1', 'ownerName', 'Mai', 'salonName', 'Time Nails', 'state', 'CA', 'step', 9,
  'staff', jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000918a', 'name', 'Kim', 'phone', '+14085556002', 'role', 'tech'),
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000918b', 'name', 'Lan', 'phone', '+14085556003', 'role', 'tech'))));
reset role;
insert into public.services (id, salon_id, category, name, minutes, price_cents, price_from) values
  ('00000000-0000-0000-0000-0000000096b1', '00000000-0000-0000-0000-0000000091a1', 'Pedicure', 'Spa pedicure', 60, 5800, false),
  ('00000000-0000-0000-0000-0000000096b2', '00000000-0000-0000-0000-0000000091a1', 'Art', 'Nail art', 30, 1500, false);
insert into public.appointments (id, salon_id, client_name, staff_id, start_at, end_at, services, status) values
  ('00000000-0000-0000-0000-0000000097a1', '00000000-0000-0000-0000-0000000091a1', 'Mia', '00000000-0000-0000-0000-00000000918a',
   now() + interval '5 minutes', now() + interval '65 minutes',
   '[{"name":"Spa pedicure","cents":5800,"minutes":60,"serviceId":"00000000-0000-0000-0000-0000000096b1"}]', 'confirmed'),
  ('00000000-0000-0000-0000-0000000097a2', '00000000-0000-0000-0000-0000000091a1', 'Trang Le', '00000000-0000-0000-0000-00000000918a',
   now() + interval '90 minutes', now() + interval '150 minutes', '[]', 'confirmed');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe03","role":"authenticated"}', true);
select public.claim_memberships();
do $$ begin
  begin perform public.tech_set_end('00000000-0000-0000-0000-0000000097a1', now() + interval '2 hours');
    insert into t_out values ('lan_end', '"ok"'); exception when others then insert into t_out values ('lan_end', to_jsonb(sqlerrm)); end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe02","role":"authenticated"}', true);
select public.claim_memberships();
select public.tech_start('00000000-0000-0000-0000-0000000097a1', '00000000-0000-0000-0000-0000000098c1');
insert into t_out values ('len0', (select to_jsonb(extract(epoch from end_at - start_at) / 60) from public.appointments where id = '00000000-0000-0000-0000-0000000097a1'));
select public.tech_add_service('00000000-0000-0000-0000-0000000098c1', '00000000-0000-0000-0000-0000000099a1', '00000000-0000-0000-0000-0000000096b2');
insert into t_out values ('len_add', (select to_jsonb(extract(epoch from end_at - start_at) / 60) from public.appointments where id = '00000000-0000-0000-0000-0000000097a1'));
select public.tech_remove_line('00000000-0000-0000-0000-0000000098c1', '00000000-0000-0000-0000-0000000099a1');
insert into t_out values ('len_rm', (select to_jsonb(extract(epoch from end_at - start_at) / 60) from public.appointments where id = '00000000-0000-0000-0000-0000000097a1'));
do $$ begin
  begin perform public.tech_add_custom('00000000-0000-0000-0000-0000000098c1', gen_random_uuid(), '1', 300, 15);
    insert into t_out values ('name1', '"ok"'); exception when others then insert into t_out values ('name1', to_jsonb(sqlerrm)); end;
  begin perform public.tech_set_end('00000000-0000-0000-0000-0000000097a1', now() - interval '30 minutes');
    insert into t_out values ('past', '"ok"'); exception when others then insert into t_out values ('past', to_jsonb(sqlerrm)); end;
end $$;
select public.tech_add_custom('00000000-0000-0000-0000-0000000098c1', gen_random_uuid(), 'Gem', 300, 15);
insert into t_out values ('set', public.tech_set_end('00000000-0000-0000-0000-0000000097a1',
  (select end_at + interval '15 minutes' from public.appointments where id = '00000000-0000-0000-0000-0000000097a1')));
insert into t_out values ('tk', public.tech_ticket('00000000-0000-0000-0000-0000000098c1'));
reset role;
insert into t_out values
  ('len_end', (select to_jsonb(extract(epoch from end_at - start_at) / 60) from public.appointments where id = '00000000-0000-0000-0000-0000000097a1')),
  ('log', (select jsonb_agg(action order by action) from public.audit_log where salon_id = '00000000-0000-0000-0000-0000000091a1' and action = 'booking.tech_time'));

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out);
begin
  if o->>'lan_end' <> 'not allowed' then raise exception 'FAIL Lan changed Kim''s time: %', o->'lan_end'; end if;
  if round((o->>'len_add')::numeric) <> round((o->>'len0')::numeric) + 30 then raise exception 'FAIL add did not add 30 min: % → %', o->'len0', o->'len_add'; end if;
  if round((o->>'len_rm')::numeric) <> round((o->>'len0')::numeric) then raise exception 'FAIL remove did not take 30 min off: %', o->'len_rm'; end if;
  if o->>'name1' <> 'name: 2 or more letters' then raise exception 'FAIL custom "1" allowed: %', o->'name1'; end if;
  if o->>'past' <> 'can''t end before now' then raise exception 'FAIL end in the past: %', o->'past'; end if;
  if round((o->>'len_end')::numeric) <> round((o->>'len0')::numeric) + 30 then raise exception 'FAIL Gem 15 + nudge 15: %', o->'len_end'; end if;
  if o->'set'->'next'->>'client' <> 'Trang' then raise exception 'FAIL next client: %', o->'set'; end if;
  if o->'tk'->'appt'->>'id' <> '00000000-0000-0000-0000-0000000097a1' or (o->'tk'->'appt'->>'canEdit')::boolean is not true then raise exception 'FAIL tech_ticket appt: %', o->'tk'->'appt'; end if;
  if (o->'tk'->'lines'->0->>'minutes')::int <> 60 then raise exception 'FAIL line minutes: %', o->'tk'->'lines'; end if;
  if o->'log' <> '["booking.tech_time"]'::jsonb then raise exception 'FAIL log: %', o->'log'; end if;
  raise notice 'PASS tech_time';
end $$;
rollback;
