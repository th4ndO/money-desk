-- Spending categories and day plans.
--
-- 1. Every spending entry can carry a category (food, transport, ...). The
--    list lives in the app (src/lib/categories.ts); the database only limits
--    the length so the list can grow without a migration.
-- 2. day_plans: what you mean to spend on a given day. A plan holds its
--    amount back from its envelope until it happens; completing it logs a
--    real spending entry (complete_day_plan) and links to it. Deleting that
--    entry (Undo) puts the plan back to planned.

alter table public.transactions
  add column category text check (char_length(category) between 1 and 40);

create table public.day_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cycle_id uuid not null,
  cycle_item_id uuid,
  date date not null,
  title text not null check (char_length(title) between 1 and 100),
  amount_cents bigint not null check (amount_cents > 0),
  category text check (char_length(category) between 1 and 40),
  -- The spending entry it became. Null while it's still a plan.
  transaction_id uuid,
  skipped boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (cycle_id, user_id) references public.cycles (id, user_id) on delete cascade,
  foreign key (cycle_item_id, cycle_id) references public.cycle_items (id, cycle_id) on delete set null (cycle_item_id),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id),
  constraint day_plans_done_not_skipped check (transaction_id is null or not skipped)
);
create index day_plans_user_date_idx on public.day_plans (user_id, date, sort_order);
create index day_plans_cycle_idx on public.day_plans (cycle_id);
create index day_plans_transaction_idx on public.day_plans (transaction_id);
create trigger set_updated_at before update on public.day_plans
  for each row execute function public.set_updated_at();

alter table public.day_plans enable row level security;
revoke all on public.day_plans from anon;
grant select, insert, update, delete on public.day_plans to authenticated;
create policy "own rows: select" on public.day_plans for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.day_plans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.day_plans for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.day_plans for delete to authenticated using ((select auth.uid()) = user_id);

-- Turn a plan into a spending entry, in one transaction, so a plan can't be
-- logged twice and an entry can't exist without its plan knowing.
-- p_today is the app's today (Johannesburg). Ticked off early, it is
-- logged today; ticked off late, on the day it was planned for. Either way
-- inside the cycle.
create or replace function public.complete_day_plan(p_id uuid, p_amount bigint, p_today date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v public.day_plans;
  v_cycle public.cycles;
  v_date date;
  v_tx uuid;
begin
  select * into v from public.day_plans where id = p_id for update;
  if not found then raise exception 'Plan not found' using errcode = 'P0002'; end if;
  if v.transaction_id is not null then raise exception 'Already logged' using errcode = 'P0004'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Amount must be above zero' using errcode = 'P0001'; end if;
  select * into v_cycle from public.cycles where id = v.cycle_id;
  if v_cycle.closed_at is not null then raise exception 'That cycle is closed' using errcode = 'P0003'; end if;
  v_date := greatest(v_cycle.start_date, least(v.date, coalesce(p_today, v.date), v_cycle.end_date));

  insert into public.transactions (cycle_id, cycle_item_id, amount_cents, date, note, kind, category)
  values (v.cycle_id, v.cycle_item_id, p_amount, v_date, v.title, 'spend', v.category)
  returning id into v_tx;

  update public.day_plans set transaction_id = v_tx, skipped = false where id = p_id;
  return v_tx;
end;
$$;
revoke all on function public.complete_day_plan(uuid, bigint, date) from public, anon;
grant execute on function public.complete_day_plan(uuid, bigint, date) to authenticated;

-- Backups now include categories and day plans.
create or replace function public.import_all(p jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  delete from public.day_plans where user_id = v_uid;
  delete from public.wishlist where user_id = v_uid;
  delete from public.allocations where user_id = v_uid;
  delete from public.transactions where user_id = v_uid;
  delete from public.cycle_items where user_id = v_uid;
  delete from public.cycles where user_id = v_uid;
  delete from public.recurring_items where user_id = v_uid;
  delete from public.income where user_id = v_uid;
  delete from public.reserves where user_id = v_uid;
  delete from public.todos where user_id = v_uid;
  delete from public.settings where user_id = v_uid;

  insert into public.settings (cycle_start_day, bank_balance_cents, bank_balance_on)
  select s.cycle_start_day, s.bank_balance_cents, s.bank_balance_on
  from jsonb_to_record(p -> 'settings') as s(
    cycle_start_day smallint, bank_balance_cents bigint, bank_balance_on date
  );

  insert into public.recurring_items (
    id, name, kind, amount_cents, due_day, frequency, interval_months,
    starts_on, ends_on, category, notes, active, sort_order
  )
  select r.id, r.name, r.kind, r.amount_cents, r.due_day, r.frequency, r.interval_months,
         r.starts_on, r.ends_on, r.category, r.notes, r.active, r.sort_order
  from jsonb_to_recordset(coalesce(p -> 'recurring_items', '[]'::jsonb)) as r(
    id uuid, name text, kind text, amount_cents bigint, due_day smallint, frequency text,
    interval_months smallint, starts_on date, ends_on date, category text, notes text,
    active boolean, sort_order integer
  );

  insert into public.cycles (id, name, start_date, end_date, pocket_cents, closed_at, notes)
  select c.id, c.name, c.start_date, c.end_date, c.pocket_cents, c.closed_at, c.notes
  from jsonb_to_recordset(coalesce(p -> 'cycles', '[]'::jsonb)) as c(
    id uuid, name text, start_date date, end_date date, pocket_cents bigint,
    closed_at timestamptz, notes text
  );

  insert into public.cycle_items (
    id, cycle_id, recurring_item_id, name, kind, category, planned_cents,
    due_date, paid, paid_on, actual_cents, sort_order
  )
  select i.id, i.cycle_id, i.recurring_item_id, i.name, i.kind, i.category, i.planned_cents,
         i.due_date, i.paid, i.paid_on, i.actual_cents, i.sort_order
  from jsonb_to_recordset(coalesce(p -> 'cycle_items', '[]'::jsonb)) as i(
    id uuid, cycle_id uuid, recurring_item_id uuid, name text, kind text, category text,
    planned_cents bigint, due_date date, paid boolean, paid_on date, actual_cents bigint,
    sort_order integer
  );

  -- Spends and loans first, then money back (which may point at a loan).
  insert into public.transactions (id, cycle_id, cycle_item_id, amount_cents, date, note, kind, counterparty, category)
  select t.id, t.cycle_id, t.cycle_item_id, t.amount_cents, t.date, t.note, coalesce(t.kind, 'spend'), t.counterparty, t.category
  from jsonb_to_recordset(coalesce(p -> 'transactions', '[]'::jsonb)) as t(
    id uuid, cycle_id uuid, cycle_item_id uuid, amount_cents bigint, date date, note text,
    kind text, counterparty text, repays_id uuid, category text
  )
  where coalesce(t.kind, 'spend') <> 'refund';

  insert into public.transactions (id, cycle_id, cycle_item_id, amount_cents, date, note, kind, counterparty, repays_id, category)
  select t.id, t.cycle_id, t.cycle_item_id, t.amount_cents, t.date, t.note, t.kind, t.counterparty, t.repays_id, t.category
  from jsonb_to_recordset(coalesce(p -> 'transactions', '[]'::jsonb)) as t(
    id uuid, cycle_id uuid, cycle_item_id uuid, amount_cents bigint, date date, note text,
    kind text, counterparty text, repays_id uuid, category text
  )
  where t.kind = 'refund';

  insert into public.income (id, amount_cents, date, source, notes)
  select x.id, x.amount_cents, x.date, x.source, x.notes
  from jsonb_to_recordset(coalesce(p -> 'income', '[]'::jsonb)) as x(
    id uuid, amount_cents bigint, date date, source text, notes text
  );

  insert into public.reserves (id, name, balance_cents, spendable, notes, sort_order)
  select x.id, x.name, x.balance_cents, x.spendable, x.notes, x.sort_order
  from jsonb_to_recordset(coalesce(p -> 'reserves', '[]'::jsonb)) as x(
    id uuid, name text, balance_cents bigint, spendable boolean, notes text, sort_order integer
  );

  insert into public.todos (id, text, done, due_date, sort_order)
  select x.id, x.text, x.done, x.due_date, x.sort_order
  from jsonb_to_recordset(coalesce(p -> 'todos', '[]'::jsonb)) as x(
    id uuid, text text, done boolean, due_date date, sort_order integer
  );

  insert into public.allocations (id, cycle_item_id, reserve_id, cycle_id, amount_cents, date, note)
  select a.id, a.cycle_item_id, a.reserve_id, a.cycle_id, a.amount_cents, a.date, a.note
  from jsonb_to_recordset(coalesce(p -> 'allocations', '[]'::jsonb)) as a(
    id uuid, cycle_item_id uuid, reserve_id uuid, cycle_id uuid, amount_cents bigint, date date, note text
  );

  insert into public.wishlist (id, name, price_cents, link, priority, notes, bought_on, sort_order)
  select w.id, w.name, w.price_cents, w.link, w.priority, w.notes, w.bought_on, w.sort_order
  from jsonb_to_recordset(coalesce(p -> 'wishlist', '[]'::jsonb)) as w(
    id uuid, name text, price_cents bigint, link text, priority smallint, notes text, bought_on date, sort_order integer
  );

  insert into public.day_plans (id, cycle_id, cycle_item_id, date, title, amount_cents, category, transaction_id, skipped, sort_order)
  select d.id, d.cycle_id, d.cycle_item_id, d.date, d.title, d.amount_cents, d.category, d.transaction_id, d.skipped, d.sort_order
  from jsonb_to_recordset(coalesce(p -> 'day_plans', '[]'::jsonb)) as d(
    id uuid, cycle_id uuid, cycle_item_id uuid, date date, title text, amount_cents bigint,
    category text, transaction_id uuid, skipped boolean, sort_order integer
  );
end;
$$;
