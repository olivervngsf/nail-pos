-- Today checklist after the 3-step setup (Dec 14, onboarding part 3): one read of what the salon has done so far.
-- Owner + manager only. Facts only (counts + yes/no), read from the real rows: nothing is ticked by hand.
create function public.setup_checks(p_salon uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.salons; b public.salon_business; a public.stripe_accounts;
begin
  if not public.is_admin(p_salon) then raise exception 'Only the owner or a manager can see the setup checklist' using errcode = '42501'; end if;
  select * into s from public.salons where id = p_salon;
  select * into b from public.salon_business where salon_id = p_salon;
  if b.salon_id is null then b.salon_id := p_salon; end if;
  select * into a from public.stripe_accounts where salon_id = p_salon;
  return jsonb_build_object(
    'setupStep', s.setup_step,
    'services', (select count(*)::int from public.services v where v.salon_id = p_salon and v.archived_at is null),
    'invited', (select count(*)::int from public.memberships m where m.salon_id = p_salon and m.archived_at is null and m.role <> 'owner'),
    'joined', (select count(*)::int from public.memberships m where m.salon_id = p_salon and m.archived_at is null and m.role <> 'owner' and m.person_id is not null),
    'stripeLinked', a.account_id is not null,
    'chargesEnabled', coalesce(a.charges_enabled, false),
    'cardSales', (select count(*)::int from public.payments p where p.salon_id = p_salon and p.method in ('card_reader', 'pay_link') and p.status = 'paid'),
    'devices', (select count(*)::int from public.devices d where d.salon_id = p_salon and d.archived_at is null),
    'businessMissing', coalesce(array_length(public._business_missing(b, s), 1), 0),
    'paidTickets', (select count(*)::int from public.tickets t where t.salon_id = p_salon and t.status = 'paid'),
    'closedDays', (select count(*)::int from public.day_closes c where c.salon_id = p_salon));
end $$;
revoke execute on function public.setup_checks(uuid) from public, anon;
grant execute on function public.setup_checks(uuid) to authenticated;
