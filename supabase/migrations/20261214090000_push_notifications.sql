-- Push notifications: a short daily message about bills due, spending not
-- logged and the weekly bank check, sent to the phones each person turned
-- notifications on for.
--
-- The app still never holds the service-role key. The daily job (Vercel
-- Cron, /api/notify) calls push_digest with its own secret; only that
-- secret's SHA-256 hash is stored here, in a schema the API can't reach.
-- Without the secret the functions refuse, and with it they return only
-- what a notification needs: bill names and amounts due, a few dates, and
-- where to deliver.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The push service's address for one browser on one device.
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;
create policy "own rows: select" on public.push_subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.push_subscriptions for delete to authenticated
  using ((select auth.uid()) = user_id);
-- Inserts go through push_claim, so one phone shared by two family members
-- notifies whoever turned notifications on last.

alter table public.settings
  -- Off: the lock screen shows counts only ("2 bills due"), never names or amounts.
  add column notify_details boolean not null default false,
  add column notify_bills boolean not null default true,
  add column notify_log boolean not null default true,
  add column notify_bank boolean not null default true,
  -- The day the last daily message went out, so a repeated cron call sends nothing.
  add column notified_on date;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.push_key (
  id smallint primary key default 1 check (id = 1),
  key_sha256 text not null check (key_sha256 ~ '^[0-9a-f]{64}$')
);

create or replace function private.push_key_ok(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.push_key
    where p_key is not null and key_sha256 = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
  );
$$;

-- This device now notifies the signed-in person.
create or replace function public.push_claim(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth);
end;
$$;

-- For each person with a subscription who hasn't had today's message yet:
-- marks them as sent for p_day and returns what the message is built from.
create or replace function public.push_digest(p_key text, p_day date)
returns table (user_id uuid, prefs jsonb, subs jsonb, facts jsonb)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.push_key_ok(p_key) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  return query
  with due as (
    update public.settings s
    set notified_on = p_day
    where (s.notified_on is null or s.notified_on < p_day)
      and exists (select 1 from public.push_subscriptions p where p.user_id = s.user_id)
    returning s.user_id, s.notify_details, s.notify_bills, s.notify_log, s.notify_bank, s.bank_balance_on
  )
  select
    d.user_id,
    jsonb_build_object('details', d.notify_details, 'bills', d.notify_bills, 'log', d.notify_log, 'bank', d.notify_bank),
    (select jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth))
       from public.push_subscriptions p where p.user_id = d.user_id),
    jsonb_build_object(
      'cycle', (select jsonb_build_object('name', c.name, 'start_date', c.start_date, 'end_date', c.end_date)
                from public.cycles c
                where c.user_id = d.user_id and c.closed_at is null and c.start_date <= p_day and c.end_date >= p_day
                limit 1),
      'bills', coalesce((
        select jsonb_agg(jsonb_build_object('name', i.name, 'due_date', i.due_date, 'cents', i.planned_cents) order by i.due_date, i.sort_order)
        from public.cycle_items i join public.cycles c on c.id = i.cycle_id
        where c.user_id = d.user_id and c.closed_at is null and c.start_date <= p_day and c.end_date >= p_day
          and i.kind <> 'envelope' and not i.paid and i.due_date is not null and i.due_date <= p_day + 1
      ), '[]'::jsonb),
      'unclosed', (select c.name from public.cycles c
                   where c.user_id = d.user_id and c.closed_at is null and c.end_date < p_day
                   order by c.end_date desc limit 1),
      'last_entry', (select (max(x.created_at) at time zone 'Africa/Johannesburg')::date from (
                       select t.created_at from public.transactions t where t.user_id = d.user_id
                       union all
                       select n.created_at from public.income n where n.user_id = d.user_id) x),
      'bank_on', d.bank_balance_on
    )
  from due d;
end;
$$;

-- A push service said this address is gone: stop sending to it.
create or replace function public.push_forget(p_key text, p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.push_key_ok(p_key) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
end;
$$;

revoke all on function private.push_key_ok(text) from public, anon, authenticated;
revoke all on function public.push_claim(text, text, text) from public, anon;
revoke all on function public.push_digest(text, date) from public, authenticated;
revoke all on function public.push_forget(text, text) from public, authenticated;
grant execute on function public.push_claim(text, text, text) to authenticated;
grant execute on function public.push_digest(text, date) to anon;
grant execute on function public.push_forget(text, text) to anon;
