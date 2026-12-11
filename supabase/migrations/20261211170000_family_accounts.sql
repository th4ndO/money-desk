-- Family accounts: extra people with their own Money Desk, each signing in
-- with their own PIN. Every row is still private to its user through the
-- existing RLS; these tables only say who the owner is and who the family
-- members are, so the owner can set or reset a member's PIN.
--
-- The app never has the service-role key, so it can't change another user's
-- password through Supabase Auth. set_family_pin does it instead, and only
-- for the owner, only for listed members, and only with an already-derived
-- password (HMAC of the PIN, computed on the server; see src/lib/pin.ts).
-- Both tables have RLS on and no policies: the functions are the only way in.

create table public.app_owner (
  id smallint primary key default 1 check (id = 1),
  user_id uuid not null references auth.users (id) on delete cascade
);
alter table public.app_owner enable row level security;
revoke all on public.app_owner from anon, authenticated;

-- The owner is the account that existed before family accounts.
insert into public.app_owner (user_id)
select id from auth.users order by created_at limit 1;

create table public.family_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 30),
  sort_order integer not null default 0
);
alter table public.family_members enable row level security;
revoke all on public.family_members from anon, authenticated;

-- The members, for the owner's Settings page. Empty for anyone else.
create or replace function public.family_list()
returns table (user_id uuid, label text, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, m.label, u.email::text
  from public.family_members m
  join auth.users u on u.id = m.user_id
  where exists (select 1 from public.app_owner o where o.user_id = auth.uid())
  order by m.sort_order, m.label;
$$;

-- Set a member's password to an already-derived PIN password.
create or replace function public.set_family_pin(p_user_id uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.app_owner o where o.user_id = auth.uid()) then
    raise exception 'Only the owner can set family PINs' using errcode = '42501';
  end if;
  if not exists (select 1 from public.family_members m where m.user_id = p_user_id) then
    raise exception 'Not a family member' using errcode = '42501';
  end if;
  if p_password is null or p_password !~ '^[0-9a-f]{64}$' then
    raise exception 'Expected a derived PIN password' using errcode = '22023';
  end if;
  update auth.users
  set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)),
      updated_at = now()
  where id = p_user_id;
end;
$$;

revoke all on function public.family_list() from public;
revoke all on function public.set_family_pin(uuid, text) from public;
grant execute on function public.family_list() to authenticated;
grant execute on function public.set_family_pin(uuid, text) to authenticated;
