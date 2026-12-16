-- Public waitlist (polishosapp.com/waitlist, Dec 16, Oliver picked look 1+ "Clean · pain solved").
-- One row per email. Written ONLY by the server route /api/waitlist (secret key): no policies, nobody reads it from a
-- browser. Platform admins read it through admin_waitlist() (Founder Admin → Waitlist).
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and length(email) between 5 and 254 and email like '%_@_%._%'),
  role text not null default 'owner' check (role in ('owner', 'manager', 'desk', 'tech')),
  techs text check (techs in ('1-4', '5-10', '11-20', '20+')),
  src text check (length(src) <= 40),
  token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  net text check (length(net) <= 64),          -- hashed network (spam limit only), never the raw IP
  confirm_sent_at timestamptz,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists waitlist_net_time on public.waitlist (net, created_at);
alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;

-- Founder Admin list (newest first). Never the token or network hash.
create or replace function public.admin_waitlist()
returns table (email text, role text, techs text, src text, confirmed_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Platform admins only' using errcode = '42501'; end if;
  return query select w.email, w.role, w.techs, w.src, w.confirmed_at, w.created_at from public.waitlist w order by w.created_at desc;
end $$;
revoke all on function public.admin_waitlist() from public, anon;
grant execute on function public.admin_waitlist() to authenticated;

-- /waitlist can't be a salon's booking link. Adds to whatever the list is now.
do $mig$
declare cur text[] := public._slug_reserved(); add text[] := array['waitlist']; w text;
begin
  foreach w in array add loop if not w = any(cur) then cur := cur || w; end if; end loop;
  execute format($f$create or replace function public._slug_reserved() returns text[] language sql immutable set search_path = '' as $b$ select %L::text[]; $b$$f$, cur);
end $mig$;
