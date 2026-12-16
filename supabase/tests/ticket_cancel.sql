-- Cancel a ticket (Dec 15, pick C): Kim undoes a wrong Start (booking back to booked, ticket voided); on her next ticket
-- she adds a service so undo is refused, asks the desk to cancel; a tech can't cancel; the owner sees the ask and
-- cancels with a reason → ticket voided, booking = walk-out, logged + owner alert. "Other" needs a note. Rolls back.
begin;
insert into auth.users (id, phone, aud, role) values
  ('00000000-0000-0000-0000-00000000fe01', '14085556001', 'authenticated', 'authenticated'),   -- owner
  ('00000000-0000-0000-0000-00000000fe02', '14085556002', 'authenticated', 'authenticated');   -- Kim, tech
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to authenticated, anon;
insert into public.platform_admins (auth_user_id) select id from auth.users on conflict do nothing;  -- salons are invite-only
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe01","role":"authenticated"}', true);
select public.save_setup(jsonb_build_object('salonId', '00000000-0000-0000-0000-0000000091a1', 'ownerName', 'Mai', 'salonName', 'Cancel Nails', 'state', 'CA', 'step', 9,
  'staff', jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-00000000918a', 'name', 'Kim', 'phone', '+14085556002', 'role', 'tech'))));
reset role;
insert into public.services (id, salon_id, category, name, minutes, price_cents, price_from) values
  ('00000000-0000-0000-0000-0000000092c1', '00000000-0000-0000-0000-0000000091a1', 'Pedicure', 'Spa pedicure', 60, 5800, false);
insert into public.appointments (id, salon_id, client_name, staff_id, start_at, end_at, services, status) values
  ('00000000-0000-0000-0000-0000000093b1', '00000000-0000-0000-0000-0000000091a1', 'Wrong', '00000000-0000-0000-0000-00000000918a', now(), now() + interval '60 minutes',
   '[{"name":"Spa pedicure","cents":5800,"minutes":60,"serviceId":"00000000-0000-0000-0000-0000000092c1"}]', 'confirmed'),
  ('00000000-0000-0000-0000-0000000093b2', '00000000-0000-0000-0000-0000000091a1', 'Rosa', '00000000-0000-0000-0000-00000000918a', now(), now() + interval '60 minutes',
   '[{"name":"Spa pedicure","cents":5800,"minutes":60,"serviceId":"00000000-0000-0000-0000-0000000092c1"}]', 'confirmed');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe02","role":"authenticated"}', true);
select public.claim_memberships();
select public.tech_start('00000000-0000-0000-0000-0000000093b1', '00000000-0000-0000-0000-0000000094d1');
insert into t_out values ('undo', public.tech_undo_start('00000000-0000-0000-0000-0000000094d1'));
select public.tech_start('00000000-0000-0000-0000-0000000093b2', '00000000-0000-0000-0000-0000000094d2');
select public.tech_add_service('00000000-0000-0000-0000-0000000094d2', '00000000-0000-0000-0000-0000000095b1', '00000000-0000-0000-0000-0000000092c1');
insert into t_out values ('undo_added', public.tech_undo_start('00000000-0000-0000-0000-0000000094d2'));
do $$ begin
  begin perform public.ticket_cancel('00000000-0000-0000-0000-0000000094d2', 'client_left');
    insert into t_out values ('tech_cancel', '"ok"'); exception when others then insert into t_out values ('tech_cancel', to_jsonb(sqlerrm)); end;
end $$;
insert into t_out values ('ask', public.tech_cancel_ask('00000000-0000-0000-0000-0000000094d2', 'client_left', 'Waited too long'));

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000fe01","role":"authenticated"}', true);
insert into t_out values ('asks', (select jsonb_agg(jsonb_build_object('number', number, 'reason', reason, 'by', asked_by)) from public.cancel_asks('00000000-0000-0000-0000-0000000091a1')));
insert into t_out values ('other_no_note', public.ticket_cancel('00000000-0000-0000-0000-0000000094d2', 'other'));
insert into t_out values ('cancel', public.ticket_cancel('00000000-0000-0000-0000-0000000094d2', 'client_left', 'Left before polish'));
insert into t_out values ('info', public.ticket_cancel_info('00000000-0000-0000-0000-0000000094d2'));
insert into t_out values ('asks_after', coalesce((select jsonb_agg(number) from public.cancel_asks('00000000-0000-0000-0000-0000000091a1')), '[]'));
reset role;
insert into t_out values
  ('t1', (select jsonb_build_object('status', status, 'reason', cancel_reason) from public.tickets where id = '00000000-0000-0000-0000-0000000094d1')),
  ('a1', (select jsonb_build_object('status', status, 'ticket', ticket_id) from public.appointments where id = '00000000-0000-0000-0000-0000000093b1')),
  ('a2', (select to_jsonb(status) from public.appointments where id = '00000000-0000-0000-0000-0000000093b2')),
  ('alert', (select jsonb_agg(kind) from public.notify_queue where salon_id = '00000000-0000-0000-0000-0000000091a1')),
  ('log', (select jsonb_agg(action order by action) from public.audit_log where salon_id = '00000000-0000-0000-0000-0000000091a1'
     and action in ('ticket.canceled', 'ticket.cancel_asked', 'ticket.start_undone')));

do $$
declare o jsonb := (select jsonb_object_agg(k, v) from t_out);
begin
  if (o->'undo'->>'ok')::boolean is not true then raise exception 'FAIL undo: %', o->'undo'; end if;
  if o->'t1'->>'status' <> 'voided' or o->'t1'->>'reason' <> 'undo_start' then raise exception 'FAIL undone ticket: %', o->'t1'; end if;
  if o->'a1'->>'status' <> 'booked' or o->'a1'->>'ticket' is not null then raise exception 'FAIL undone booking: %', o->'a1'; end if;
  if o->'undo_added'->>'reason' <> 'added' then raise exception 'FAIL undo after add: %', o->'undo_added'; end if;
  if o->>'tech_cancel' <> 'desk only' then raise exception 'FAIL tech cancelled: %', o->'tech_cancel'; end if;
  if (o->'ask'->>'ok')::boolean is not true then raise exception 'FAIL ask: %', o->'ask'; end if;
  if o->'asks'->0->>'reason' <> 'client_left' or o->'asks'->0->>'by' <> 'Kim' then raise exception 'FAIL asks: %', o->'asks'; end if;
  if o->'other_no_note'->>'reason' <> 'note' then raise exception 'FAIL other without note: %', o->'other_no_note'; end if;
  if (o->'cancel'->>'ok')::boolean is not true then raise exception 'FAIL cancel: %', o->'cancel'; end if;
  if o->'info'->>'status' <> 'voided' or o->'info'->>'reason' <> 'client_left' or o->'info'->>'note' <> 'Left before polish' then raise exception 'FAIL info: %', o->'info'; end if;
  if o->'asks_after' <> '[]'::jsonb then raise exception 'FAIL ask still open: %', o->'asks_after'; end if;
  if o->>'a2' <> 'walked_out' then raise exception 'FAIL booking: %', o->'a2'; end if;
  if o->'alert' <> '["ticket_canceled"]'::jsonb then raise exception 'FAIL alert: %', o->'alert'; end if;
  if o->'log' <> '["ticket.cancel_asked", "ticket.canceled", "ticket.start_undone"]'::jsonb then raise exception 'FAIL log: %', o->'log'; end if;
  raise notice 'PASS ticket_cancel';
end $$;
rollback;
