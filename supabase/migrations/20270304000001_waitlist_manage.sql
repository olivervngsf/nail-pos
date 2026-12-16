-- Manage waitlist signups in Founder Admin → Waitlist (Oliver, Dec 16): a status per person, a short note, Remove.
-- Remove = hidden from the list (removed_at), never deleted, so a repeat signup can't sneak back as "New".
alter table public.waitlist
  add column if not exists status text not null default 'new' check (status in ('new', 'contacted', 'demo', 'no_fit')),
  add column if not exists note text check (length(note) <= 500),
  add column if not exists updated_at timestamptz,
  add column if not exists removed_at timestamptz;

drop function if exists public.admin_waitlist();
create function public.admin_waitlist()
returns table (id uuid, email text, role text, techs text, src text, status text, note text, confirmed_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Platform admins only' using errcode = '42501'; end if;
  return query select w.id, w.email, w.role, w.techs, w.src, w.status, w.note, w.confirmed_at, w.created_at
    from public.waitlist w where w.removed_at is null order by w.created_at desc;
end $$;
revoke all on function public.admin_waitlist() from public, anon;
grant execute on function public.admin_waitlist() to authenticated;

-- One save for the details box: status, note, or remove. Admins only.
create or replace function public.admin_waitlist_save(p_id uuid, p_status text default null, p_note text default null, p_remove boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Platform admins only' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('new', 'contacted', 'demo', 'no_fit') then raise exception 'Unknown status'; end if;
  update public.waitlist set
    status = coalesce(p_status, status),
    note = case when p_note is null then note else nullif(left(btrim(p_note), 500), '') end,
    removed_at = case when p_remove then now() else removed_at end,
    updated_at = now()
  where id = p_id and removed_at is null;
  if not found then raise exception 'Not on the list'; end if;
end $$;
revoke all on function public.admin_waitlist_save(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_waitlist_save(uuid, text, text, boolean) to authenticated;
