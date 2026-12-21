import Link from "next/link";
import { Money } from "@/components/Money";
import { PageHeader } from "@/components/PageHeader";
import { requireUser } from "@/lib/auth";
import { HistoryList } from "@/components/HistoryList";
import { asRecurringItems, getCycleBundle, getCycles, getHistorySources, getReadyToAllocate, getRecurring, getSettings } from "@/lib/data";
import { generateCycleItems, plannedTotal, proposeNextCycle } from "@/lib/cycles";
import { SetUpNextCycle } from "./SetUpNextCycle";
import { HISTORY_FILTERS, buildHistory } from "@/lib/history";
import { formatShortDate, todayJHB } from "@/lib/dates";
import { formatZAR } from "@/lib/money";
import { cycleStatus, summariseCycle } from "@/lib/summary";
import type { ReserveRow } from "@/lib/types";
import { AllocateForm, type TargetGroup } from "./AllocateForm";

export const metadata = { title: "Allocate" };

export default async function AllocatePage({ searchParams }: PageProps<"/allocate">) {
  const { supabase } = await requireUser();
  const today = todayJHB();
  const { cycle: wanted } = await searchParams;

  const [ready, cycles, reservesRes, sources, settings, recurring] = await Promise.all([
    getReadyToAllocate(supabase),
    getCycles(supabase),
    supabase.from("reserves").select("id, name, balance_cents, spendable, notes, sort_order").order("sort_order"),
    getHistorySources(supabase),
    getSettings(supabase),
    getRecurring(supabase),
  ]);
  const allocated = buildHistory(sources).filter(HISTORY_FILTERS.allocations);
  const allocatedTotal = allocated.reduce((t, e) => t + e.amount, 0);
  const incomeTotal = sources.income.reduce((t, i) => t + i.amount_cents, 0);
  const byDestination = new Map<string, number>();
  for (const e of allocated) {
    const where = e.title.replace(/^Allocated to /, "");
    byDestination.set(where, (byDestination.get(where) ?? 0) + e.amount);
  }
  const reserves = (reservesRes.data ?? []) as ReserveRow[];

  // Open cycles that can still take money: current, upcoming, or ended but not closed.
  const open = cycles
    .filter((c) => cycleStatus(c, today) !== "closed")
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  const current = open.find((c) => cycleStatus(c, today) === "active");
  // The next cycle can be set up early when nothing after today exists yet.
  const proposal = proposeNextCycle(today, settings.cycle_start_day, cycles);
  const upcoming =
    proposal && proposal.start_date > today && !cycles.some((c) => c.start_date > today) && recurring.some((r) => r.active)
      ? { ...proposal, planned: plannedTotal(generateCycleItems(asRecurringItems(recurring), proposal.start_date, proposal.end_date)) }
      : null;
  const settingUp = wanted === "next" && upcoming !== null;
  const selected = settingUp
    ? undefined
    : (open.find((c) => c.id === wanted) ?? current ?? open.find((c) => c.start_date > today) ?? open.at(-1));
  const bundle = selected ? await getCycleBundle(supabase, selected.id) : null;

  const groups: TargetGroup[] = [];
  if (!bundle) {
    groups.push({
      title: "Reserves",
      targets: reserves.map((r) => ({ key: `pot:${r.id}`, name: r.name, detail: `${formatZAR(r.balance_cents)} in the pot` })),
    });
  } else {
    const s = summariseCycle(bundle.cycle, bundle.items, bundle.transactions, today);
    const left = new Map(s.envelopes.map((e) => [e.id, e.remaining]));
    const gap = s.planned - s.pocket;
    if (gap > 0) {
      groups.push({
        title: "Fund what's already planned",
        targets: [
          {
            key: `fund:${bundle.cycle.id}`,
            name: `${bundle.cycle.name} plan`,
            detail: `${formatZAR(gap)} planned but not funded yet`,
            fill: Math.min(gap, Math.max(0, ready)),
          },
        ],
      });
    }
    groups.push({
      title: `Envelopes · ${bundle.cycle.name}`,
      targets: bundle.items
        .filter((i) => i.kind === "envelope")
        .map((i) => ({
          key: `item:${i.id}`,
          name: i.name,
          detail: `${formatZAR(i.planned_cents)} allocated · ${formatZAR(left.get(i.id) ?? i.planned_cents)} left`,
        })),
    });
    groups.push({
      title: "Reserves",
      targets: reserves.map((r) => ({ key: `pot:${r.id}`, name: r.name, detail: `${formatZAR(r.balance_cents)} in the pot` })),
    });
    groups.push({
      folded: true,
      title: `Bills and savings · ${bundle.cycle.name}`,
      targets: bundle.items
        .filter((i) => i.kind !== "envelope")
        .map((i) => ({
          key: `item:${i.id}`,
          name: i.name,
          detail: `${formatZAR(i.planned_cents)} allocated${i.paid ? " · paid" : i.due_date ? ` · due ${formatShortDate(i.due_date)}` : ""}`,
        })),
    });
  }
  return (
    <div className="space-y-6">
      <PageHeader title="Allocate" />

      <section className="card" data-tour="allocate-ready">
        <p className="text-sm text-muted">Ready to allocate</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight"><Money cents={ready} signed /></p>
        <p className="mt-1 text-sm text-muted">
          <Link href="/income" className="link tap">Record income</Link>
        </p>
      </section>

      {(open.length > 1 || upcoming) && (
        <nav aria-label="Choose a cycle" className="chips">
          {open.map((c) => (
            <Link
              key={c.id}
              href={`/allocate?cycle=${c.id}`}
              aria-current={!settingUp && c.id === selected?.id ? "page" : undefined}
              className="chip"
            >
              {c.name.split(" ")[0]}
              {c.start_date > today && <span className="chip-note">from {formatShortDate(c.start_date)}</span>}
            </Link>
          ))}
          {upcoming && (
            <Link href="/allocate?cycle=next" aria-current={settingUp ? "page" : undefined} className="chip" data-tour="next-cycle">
              {upcoming.name.split(" ")[0]}
              <span className="chip-note">from {formatShortDate(upcoming.start_date)}</span>
            </Link>
          )}
        </nav>
      )}

      {settingUp && upcoming ? (
        <SetUpNextCycle name={upcoming.name} start={upcoming.start_date} end={upcoming.end_date} planned={upcoming.planned} ready={ready} />
      ) : ready <= 0 ? (
        <p className="notice">
          {ready < 0
            ? "You've allocated more than you recorded. Add income or undo an allocation."
            : "Nothing to allocate. Record income first."}
        </p>
      ) : (
        <AllocateForm ready={ready} groups={groups} today={today} />
      )}

      <section aria-labelledby="alloc-history" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 id="alloc-history" className="section-title">Allocation history</h2>
          <Link href="/history?show=allocations" className="link tap text-sm">In History</Link>
        </div>
        <div className="card grid grid-cols-2 gap-1 text-sm">
          <span className="text-muted">Income recorded</span>
          <Money cents={incomeTotal} className="text-right" />
          <span className="text-muted">Allocated</span>
          <Money cents={allocatedTotal} className="text-right" />
          <span className="font-semibold">Ready to allocate</span>
          <Money cents={ready} signed className="text-right font-semibold" />
        </div>
        {byDestination.size > 0 && (
          <details className="card">
            <summary className="font-medium">Where it went ({byDestination.size})</summary>
            <ul className="mt-2">
              {[...byDestination.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([where, amount]) => (
                  <li key={where} className="row text-sm">
                    <span className="min-w-0 flex-1 truncate">{where}</span>
                    <Money cents={amount} />
                  </li>
                ))}
            </ul>
          </details>
        )}
        <HistoryList entries={allocated} empty="Nothing allocated yet." />
      </section>

    </div>
  );
}
