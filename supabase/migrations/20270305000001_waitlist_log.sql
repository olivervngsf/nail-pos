-- Waitlist history (Oliver, Dec 16): every status change, note and remove is kept with the time and the admin's name,
-- so Oliver and Elang see the same page. Notes are added, never overwritten (waitlist.note = the newest, for the list).
-- Server-written only: no policies; admins read it through admin_waitlist_log().
create table if not exists public.waitlist_log (
  id bigint generated always as identity primary key,
  waitlist_id uuid not null references public.waitlist(id),
  kind text not null check (kind in ('status', 'note', 'removed')),
  value text check (length(value) <= 500),
  by_auth uuid,
  by_name text not null,
  at timestamptz not null default now()
);
create index if not exists waitlist_log_item on public.waitlist_log (waitlist_id, at);
alter table public.waitlist_log enable row level security;
revoke all on public.waitlist_log from anon, authenticated;

-- Same name rule as Admin → System: platform_admins.note first (cut before " ("), then profile name, then "Admin".
create or replace function public._me_admin_name() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select public._admin_label(a.note, p.name) from public.platform_admins a
                   left join public.people p on p.auth_user_id = a.auth_user_id where a.auth_user_id = auth.uid() limit 1), 'Admin');
$$;
revoke execute on function public._me_admin_name() from public, anon, authenticated;

-- Status, a NEW note, or remove. Each change = one log row. A same status again logs nothing.
create or replace function public.admin_waitlist_save(p_id uuid, p_status text default null, p_note text default null, p_remove boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare cur text; n text := nullif(left(btrim(coalesce(p_note, '')), 500), ''); who text;
begin
  if not public.is_platform_admin() then raise exception 'Platform admins only' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('new', 'contacted', 'demo', 'no_fit') then raise exception 'Unknown status'; end if;
  select status into cur from public.waitlist where id = p_id and removed_at is null for update;
  if not found then raise exception 'Not on the list'; end if;
  who := public._me_admin_name();
  if p_status is not null and p_status <> cur then
    update public.waitlist set status = p_status, updated_at = now() where id = p_id;
    insert into public.waitlist_log (waitlist_id, kind, value, by_auth, by_name) values (p_id, 'status', p_status, auth.uid(), who);
  end if;
  if n is not null then
    update public.waitlist set note = n, updated_at = now() where id = p_id;
    insert into public.waitlist_log (waitlist_id, kind, value, by_auth, by_name) values (p_id, 'note', n, auth.uid(), who);
  end if;
  if p_remove then
    update public.waitlist set removed_at = now(), updated_at = now() where id = p_id;
    insert into public.waitlist_log (waitlist_id, kind, by_auth, by_name) values (p_id, 'removed', auth.uid(), who);
  end if;
end $$;
revoke all on function public.admin_waitlist_save(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_waitlist_save(uuid, text, text, boolean) to authenticated;

-- One signup's history, newest first.
create or replace function public.admin_waitlist_log(p_id uuid)
returns table (kind text, value text, by_name text, at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Platform admins only' using errcode = '42501'; end if;
  return query select l.kind, l.value, l.by_name, l.at from public.waitlist_log l where l.waitlist_id = p_id order by l.at desc, l.id desc;
end $$;
revoke all on function public.admin_waitlist_log(uuid) from public, anon;
grant execute on function public.admin_waitlist_log(uuid) to authenticated;
