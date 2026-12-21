-- Day plans in the morning notification.
--
-- push_digest also returns today's open plans and how many earlier plans are
-- still waiting to be ticked off or skipped. A new setting, notify_plans
-- (on by default), lets the person leave them out. Signature, security and
-- grants are unchanged: create or replace keeps the existing privileges.

alter table public.settings add column if not exists notify_plans boolean not null default true;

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
    returning s.user_id, s.notify_details, s.notify_bills, s.notify_log, s.notify_bank, s.notify_plans, s.bank_balance_on
  )
  select
    d.user_id,
    jsonb_build_object('details', d.notify_details, 'bills', d.notify_bills, 'log', d.notify_log, 'bank', d.notify_bank, 'plans', d.notify_plans),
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
      'bank_on', d.bank_balance_on,
      -- Still to happen today, in the order they're listed on Plan.
      'plans', coalesce((
        select jsonb_agg(jsonb_build_object('name', p.title, 'cents', p.amount_cents) order by p.sort_order, p.created_at)
        from public.day_plans p
        where p.user_id = d.user_id and p.date = p_day and p.transaction_id is null and not p.skipped
      ), '[]'::jsonb),
      -- Earlier plans in open cycles never ticked off or skipped.
      'plans_earlier', (
        select count(*) from public.day_plans p join public.cycles c on c.id = p.cycle_id
        where p.user_id = d.user_id and c.closed_at is null and p.date < p_day
          and p.transaction_id is null and not p.skipped
      )
    )
  from due d;
end;
$$;
