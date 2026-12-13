-- Ready for bill: a tech adds upsells while the client is in the chair, then "Send to front desk" locks the ticket for
-- techs (no add / custom / remove). Another tech without a line can't send it. The desk can reopen it (logged), and the
-- desk can still edit a ready ticket. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fe01', '14085554001', 'authenticated', 'authenticated'),   -- owner at the desk
  ('00000000-0000-0000-0000-00000000fe02', '14085554002', 'authenticated', 'authenticated'),   -- Kim, tech
  ('00000000-0000-0000-0000-00000000fe03', '14085554003', 'authenticated', 'authenticated');   -- Lan, tech
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon;
insert into public.platform_admins (auth_user_id) select id from auth.users on conflict do nothing;  -- salons are invite-only
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000080a1', 'ownerName', 'Mai', 'salonName', 'Ready Nails', 'state', 'CA', 'step', 9,
  'staff', jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000808a', 'name', 'Kim', 'phone', '+14085554002', 'role', 'tech'),
    jsonb_build_object('id', '00000000-0000-0000-0000-00000000808b', 'name', 'Lan', 'phone', '+14085554003', 'role', 'tech'))));
reset role;
insert into public.services (id, salon_id, category, name, minutes, price_cents, price_from) values
  ('00000000-0000-0000-0000-0000000082b1', '00000000-0000-0000-0000-0000000080a1', 'Manicure', 'Gel manicure', 45, 3500, false);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe01","role":"authenticated"}', true);
select public.save_ticket(jsonb_build_object('id', '00000000-0000-0000-0000-0000000080c1', 'salonId', '00000000-0000-0000-0000-0000000080a1', 'lines', '[]'::jsonb));

-- Kim upsells in the chair, Lan (no line) can't send it, Kim sends it to the desk
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe02","role":"authenticated"}', true);
select public.claim_memberships();
select public.tech_add_service('00000000-0000-0000-0000-0000000080c1', '00000000-0000-0000-0000-0000000081a1', '00000000-0000-0000-0000-0000000082b1');
select public.tech_add_custom('00000000-0000-0000-0000-0000000080c1', '00000000-0000-0000-0000-0000000081a2', 'Chrome powder', 1500, 10);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe03","role":"authenticated"}', true);
select public.claim_memberships();
do $$ begin
  begin perform public.tech_ready('00000000-0000-0000-0000-0000000080c1'); insert into t_out values ('lan_send', '"ok"');
  exception when others then insert into t_out values ('lan_send', to_jsonb(sqlerrm)); end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe02","role":"authenticated"}', true);
select public.tech_ready('00000000-0000-0000-0000-0000000080c1');
insert into t_out values ('ticket_view', public.tech_ticket('00000000-0000-0000-0000-0000000080c1'));
do $$ begin
  begin perform public.tech_add_service('00000000-0000-0000-0000-0000000080c1', gen_random_uuid(), '00000000-0000-0000-0000-0000000082b1');
    insert into t_out values ('add_after', '"ok"'); exception when others then insert into t_out values ('add_after', to_jsonb(sqlerrm)); end;
  begin perform public.tech_add_custom('00000000-0000-0000-0000-0000000080c1', gen_random_uuid(), 'Gold', 500, 5);
    insert into t_out values ('custom_after', '"ok"'); exception when others then insert into t_out values ('custom_after', to_jsonb(sqlerrm)); end;
  begin perform public.tech_remove_line('00000000-0000-0000-0000-0000000080c1', '00000000-0000-0000-0000-0000000081a2');
    insert into t_out values ('remove_after', '"ok"'); exception when others then insert into t_out values ('remove_after', to_jsonb(sqlerrm)); end;
  -- a tech can't reopen it
  begin perform public.ticket_reopen_tech('00000000-0000-0000-0000-0000000080c1');
    insert into t_out values ('tech_reopen', '"ok"'); exception when others then insert into t_out values ('tech_reopen', to_jsonb(sqlerrm)); end;
end $$;
reset role;
insert into t_out values ('sub_locked', to_jsonb((select subtotal_cents from public.tickets where id = '00000000-0000-0000-0000-0000000080c1')));

-- The desk reopens it: Kim can add again
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe01","role":"authenticated"}', true);
select public.ticket_reopen_tech('00000000-0000-0000-0000-0000000080c1');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe02","role":"authenticated"}', true);
select public.tech_add_custom('00000000-0000-0000-0000-0000000080c1', '00000000-0000-0000-0000-0000000081a3', 'Nail art', 1000, 10);
reset role;
insert into t_out values
  ('sub_after', to_jsonb((select subtotal_cents from public.tickets where id = '00000000-0000-0000-0000-0000000080c1'))),
  ('log', (select jsonb_agg(action order by action) from public.audit_log where salon_id = '00000000-0000-0000-0000-0000000080a1'
     and action in ('ticket.tech_ready', 'ticket.tech_reopened')));

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out);
begin
  if o->>'lan_send' <> 'not allowed' then raise exception 'FAIL a tech with no line sent the ticket: %', o->'lan_send'; end if;
  if o->'ticket_view'->>'ready_at' is null or o->'ticket_view'->>'ready_by' <> 'Kim' then raise exception 'FAIL tech_ticket ready: %', o->'ticket_view'; end if;
  if o->>'add_after' <> 'sent to the front desk' then raise exception 'FAIL add after ready: %', o->'add_after'; end if;
  if o->>'custom_after' <> 'sent to the front desk' then raise exception 'FAIL custom after ready: %', o->'custom_after'; end if;
  if o->>'remove_after' <> 'sent to the front desk' then raise exception 'FAIL remove after ready: %', o->'remove_after'; end if;
  if o->>'tech_reopen' <> 'not allowed' then raise exception 'FAIL a tech reopened: %', o->'tech_reopen'; end if;
  if (o->>'sub_locked')::int <> 5000 then raise exception 'FAIL locked subtotal changed: %', o->'sub_locked'; end if;
  if (o->>'sub_after')::int <> 6000 then raise exception 'FAIL add after reopen: %', o->'sub_after'; end if;
  if o->'log' <> '["ticket.tech_ready", "ticket.tech_reopened"]'::jsonb then raise exception 'FAIL log: %', o->'log'; end if;
  raise notice 'PASS tech_ready_for_bill';
end $$;
rollback;
