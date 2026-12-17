import { Money } from "@/components/Money";
import { PageHeader } from "@/components/PageHeader";
import { requireUser } from "@/lib/auth";
import { cycleStartFor } from "@/lib/cycles";
import { asRecurringItems, getCycleBundle, getCycleCovering, getCycles, getItemsAndTransactions, getReadyToAllocate, getRecurring, getSettings } from "@/lib/data";
import { addDays, formatDate, formatShortDate, monthName, parseISODate, todayJHB } from "@/lib/dates";
import { computeRunway } from "@/lib/runway";
import { summariseCycle } from "@/lib/summary";
import type { IncomeRow } from "@/lib/types";
import Link from "next/link";
import { BalanceForm, DeleteIncome, IncomeForm, UndoAllocation } from "./forms";

export const metadata = { title: "Income" };

export default async function IncomePage() {
  const { supabase } = await requireUser();
  const today = todayJHB();
  const [settings, recurring, cycles, current, incomeRes, reservesRes] = await Promise.all([
    getSettings(supabase),
    getRecurring(supabase),
    getCycles(supabase),
    getCycleCovering(supabase, today),
    supabase.from("income").select("id, amount_cents, date, source, notes").order("date", { ascending: false }).limit(200),
    supabase.from("reserves").select("id, name, balance_cents, spendable"),
  ]);
  // One more round of queries, all at once: allocation history, the current
  // cycle's figures, and the items of cycles already created ahead.
  const nextStart = current ? addDays(current.end_date, 1) : cycleStartFor(today, settings.cycle_start_day);
  const future = cycles.filter((c) => c.start_date >= nextStart && !c.closed_at);
  const [ready, allocRes, itemNames, bundle, { items: futureItems }] = await Promise.all([
    getReadyToAllocate(supabase),
    supabase.from("allocations").select("id, cycle_item_id, reserve_id, cycle_id, amount_cents, date, note").order("date", { ascending: false }).order("created_at", { ascending: false }).limit(50),
    supabase.from("cycle_items").select("id, name, cycles(name)"),
    current && !current.closed_at ? getCycleBundle(supabase, current.id) : Promise.resolve(null),
    getItemsAndTransactions(supabase, future.map((c) => c.id)),
  ]);
  const allocations = allocRes.data ?? [];
  const itemLabel = new Map(
    (itemNames.data ?? []).map((i) => {
      const cyc = i.cycles as unknown as { name: string } | null;
      return [i.id as string, `${i.name}${cyc ? ` · ${cyc.name}` : ""}`];
    }),
  );
  const potLabel = new Map((reservesRes.data ?? []).map((r) => [r.id as string, `${r.name} (reserve)`]));
  const cycleLabel = new Map(cycles.map((c) => [c.id, `${c.name} plan (pocket)`]));
  const income = (incomeRes.data ?? []) as IncomeRow[];
  const spendableReserves = (reservesRes.data ?? []).filter((r) => r.spendable).reduce((s, r) => s + r.balance_cents, 0);

  // What the current cycle still needs: unpaid bills plus unspent envelope money.
  let currentCommitted = 0;
  if (bundle) {
    const s = summariseCycle(bundle.cycle, bundle.items, bundle.transactions, today);
    currentCommitted = s.billsDue + s.envelopes.reduce((sum, e) => sum + Math.max(0, e.remaining), 0);
  }
  const futureCycles = future
    .map((c) => ({
      name: c.name,
      start_date: c.start_date,
      end_date: c.end_date,
      planned: futureItems.filter((i) => i.cycle_id === c.id).reduce((s, i) => s + i.planned_cents, 0),
      source: "existing" as const,
    }))
    .sort((a, b) => a.start_date.localeCompare(b.start_date));

  const runway =
    settings.bank_balance_cents === null
      ? null
      : computeRunway({
          bankBalance: settings.bank_balance_cents,
          spendableReserves,
          currentCommitted,
          futureCycles,
          recurring: asRecurringItems(recurring),
          startDay: settings.cycle_start_day,
          nextStart,
        });

  // Income grouped by calendar month.
  const months = new Map<string, IncomeRow[]>();
  for (const row of income) {
    const key = row.date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), row]);
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Income" />

      <section className="hero" aria-labelledby="ready-title">
        <p id="ready-title" className="relative z-10 text-sm font-medium text-white/85">Ready to allocate</p>
        <p className="hero-amount relative z-10 mt-2"><Money cents={ready} signed /></p>
        <div className="relative z-10 mt-4 flex flex-wrap items-center gap-3">
          <Link href="/allocate" className="btn btn-on-hero">Allocate</Link>
          <Link href="/split?mode=received" className="btn btn-hero-ghost">Save &amp; spend</Link>
        </div>
      </section>

      <section className="card space-y-4" aria-labelledby="runway-title">
        <h2 id="runway-title" className="section-title">Runway</h2>
        {runway ? (
          <>
            <div>
              <p className="display text-5xl font-bold">
                {runway.cyclesCovered} <span className="text-lg font-normal text-muted">cycles</span>
              </p>
              <p className="mt-1">
                {runway.runsOutOn
                  ? <>Money runs out around <strong>{formatDate(runway.runsOutOn)}</strong> at the current plan.</>
                  : "Covers more than two years at the current plan."}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted">Bank balance</dt><dd className="text-right"><Money cents={settings.bank_balance_cents ?? 0} /></dd>
              <dt className="text-muted">+ Spendable reserves</dt><dd className="text-right"><Money cents={spendableReserves} /></dd>
              <dt className="text-muted">− Still needed this cycle</dt><dd className="text-right"><Money cents={currentCommitted} /></dd>
              <dt className="font-semibold">Available for future cycles</dt><dd className="text-right font-semibold"><Money cents={runway.available} signed /></dd>
              <dt className="text-muted">Average cycle cost</dt><dd className="text-right"><Money cents={runway.averageCycleCost} /></dd>
            </dl>
            <details>
              <summary className="text-sm text-muted hover:text-text">Cycle by cycle</summary>
              <ul className="mt-2">
                {runway.schedule.slice(0, 8).map((c) => (
                  <li key={c.start_date} className="row text-sm">
                    <span className="flex-1">
                      {c.name} <span className="text-muted">({formatShortDate(c.start_date)}){c.source === "existing" ? " · created" : ""}</span>
                    </span>
                    <Money cents={c.planned} />
                    <span className={`w-16 text-right ${c.covered === "full" ? "text-good" : c.covered === "part" ? "text-warn" : "text-bad"}`}>
                      {c.covered === "full" ? "covered" : c.covered === "part" ? "part" : "short"}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </>
        ) : (
          <p className="text-muted">Enter your bank balance to see how long it lasts.</p>
        )}
        <BalanceForm balance={settings.bank_balance_cents} on={settings.bank_balance_on} today={today} />
        {settings.bank_balance_on && (
          <p className="text-xs text-muted">Balance last updated {formatDate(settings.bank_balance_on)}.</p>
        )}
      </section>

      <section className="card" aria-labelledby="log-income-title">
        <h2 id="log-income-title" className="section-title mb-3">Record income</h2>
        <IncomeForm today={today} />
      </section>

      <section aria-labelledby="alloc-title">
        <div className="section-head">
          <h2 id="alloc-title" className="section-title">Allocations</h2>
          <Link href="/history?show=allocations" className="section-link">Full history</Link>
        </div>
        {allocations.length === 0 ? (
          <p className="text-muted">Nothing allocated yet.</p>
        ) : (
          <ul className="list-card">
            {allocations.map((a) => (
              <li key={a.id} className="row py-3">
                <span aria-hidden className="icon-tile h-9 w-9 tone-info">
                  <svg viewBox="0 0 24 24" className="h-[1.125rem] w-[1.125rem]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {a.cycle_item_id
                      ? itemLabel.get(a.cycle_item_id)
                      : a.cycle_id
                        ? cycleLabel.get(a.cycle_id)
                        : potLabel.get(a.reserve_id as string)}
                  </p>
                  <p className="text-sm text-muted">{formatShortDate(a.date)}{a.note ? ` · ${a.note}` : ""}</p>
                </div>
                <Money cents={a.amount_cents} className="font-semibold" />
                <UndoAllocation id={a.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history-title">
        <div className="section-head">
          <h2 id="history-title" className="section-title">History</h2>
        </div>
        {income.length === 0 && <p className="text-muted">No income recorded yet.</p>}
        {[...months.entries()].map(([key, rows]) => {
          const { y, m } = parseISODate(`${key}-01`);
          return (
            <div key={key} className="mb-4">
              <div className="mb-1.5 flex items-baseline justify-between px-1">
                <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{monthName(m)} {y}</h3>
                <Money cents={rows.reduce((s, r) => s + r.amount_cents, 0)} className="text-sm font-semibold text-good" />
              </div>
              <ul className="list-card">
                {rows.map((r) => (
                  <li key={r.id} className="block py-3">
                    <details>
                      <summary className="flex items-center gap-3">
                        <span aria-hidden className="icon-tile h-9 w-9 tone-good">
                  <svg viewBox="0 0 24 24" className="h-[1.125rem] w-[1.125rem]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v12M6 10l6 6 6-6M5 20h14" /></svg>
                </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{r.source}</p>
                          <p className="text-sm text-muted">{formatShortDate(r.date)}{r.notes ? ` · ${r.notes}` : ""}</p>
                        </div>
                        <Money cents={r.amount_cents} className="font-semibold text-good" />
                      </summary>
                      <div className="mt-3 space-y-2">
                        <IncomeForm income={r} today={today} />
                        <DeleteIncome id={r.id} />
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
    </div>
  );
}
