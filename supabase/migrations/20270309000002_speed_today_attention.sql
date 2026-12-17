-- A6: Today "needs attention" = the top database time user in load test Run 2 (490 ms each, every desk screen).
-- Birthdays now count visits only for clients with a birthday this week, not facts for every client.
CREATE OR REPLACE FUNCTION public.today_attention(p_salon uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare tz text; d0 timestamptz; d1 timestamptz;
begin
  if not public._is_desk(p_salon) then raise exception 'not allowed'; end if;
  select time_zone into tz from public.salons where id = p_salon;
  d0 := date_trunc('day', now() at time zone tz) at time zone tz; d1 := d0 + interval '1 day';
  return jsonb_build_object(
    'licenses', coalesce((select jsonb_agg(jsonb_build_object('name', m.display_name, 'expires', m.license_expires) order by m.license_expires)
      from public.memberships m where m.salon_id = p_salon and m.archived_at is null and m.license_expires is not null
        and m.license_expires <= (now() at time zone tz)::date + 30), '[]'),
    'birthdays', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'birthday', c.birthday, 'visits', f.visits) order by
        make_date(extract(year from now() at time zone tz)::int, extract(month from c.birthday)::int, least(extract(day from c.birthday)::int, 28)))
      from public.clients c cross join lateral (
        select count(*)::int as visits from public.tickets t where t.client_id = c.id and t.status = 'paid') f
      where c.salon_id = p_salon and c.archived_at is null and c.birthday is not null and f.visits >= 3
        and (make_date(extract(year from now() at time zone tz)::int, extract(month from c.birthday)::int, least(extract(day from c.birthday)::int, 28))
             - (now() at time zone tz)::date) between 0 and 7), '[]'),
    'readyForBill', coalesce((select jsonb_agg(jsonb_build_object('ticketId', t.id, 'name', coalesce(c.name, ''), 'cents', t.subtotal_cents - t.discount_cents))
      from public.appointments a join public.tickets t on t.id = a.ticket_id left join public.clients c on c.id = t.client_id
      where a.salon_id = p_salon and a.status = 'arrived' and a.end_at <= now() and a.start_at >= d0 and t.status = 'open'), '[]'));
end $function$;
