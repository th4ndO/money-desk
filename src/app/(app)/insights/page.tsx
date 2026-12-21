import Link from "next/link";
import { CategoryBars, CycleColumns, GrowthLine, GuideBar } from "@/components/charts";
import { Money } from "@/components/Money";
import { requireUser } from "@/lib/auth";
import { categoryByKey } from "@/lib/categories";
import { ensureCurrentCycle } from "@/lib/cycle-start";
import { getItemsAndTransactions, getRecurring } from "@/lib/data";
import { daysInclusive, todayJHB } from "@/lib/dates";
import { type Breakdown, breakdown, improvements, livedOn, savingsGrowth, spending } from "@/lib/insights";
import { TARGET_MONTHS } from "@/lib/split";
import type { CycleRow } from "@/lib/types";
import { emergencyPots, monthlyEssentials } from "@/lib/where-to-save";

export const metadata = { title: "Insights" };

const HISTORY = 6;
const shortName = (name: string) => name.slice(0, 3);
const TONE_ICON = {
  warn: { tone: "tone-warn", d: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" },
  info: { tone: "tone-info", d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01" },
} as const;

/** Where the money went, how it's growing, and what to do better. */
export default async function InsightsPage({ searchParams }: PageProps<"/insights">) {
  const { supabase } = await requireUser();
  const today = todayJHB();
  await ensureCurrentCycle(supabase, today);

  const [cyclesRes, allocRes, incomeRes, reservesRes, recurring] = await Promise.all([
    supabase.from("cycles").select("id, name, start_date, end_date, pocket_cents, closed_at, notes").lte("start_date", today).order("start_date", { ascending: false }).limit(HISTORY),
    supabase.from("allocations").select("amount_cents, date").not("reserve_id", "is", null),
    supabase.from("income").select("amount_cents, date"),
    supabase.from("reserves").select("balance_cents, spendable"),
    getRecurring(supabase),
  ]);
  for (const r of [cyclesRes, allocRes, incomeRes, reservesRes]) if (r.error) throw r.error;
  const cycles = ((cyclesRes.data ?? []) as CycleRow[]).reverse();

  if (cycles.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl leading-tight">Insights</h1>
        <p className="notice">Insights appear once you have a cycle with some spending in it.</p>
      </div>
    );
  }

  const { items, transactions } = await getItemsAndTransactions(supabase, cycles.map((c) => c.id));
  const inRange = (d: string, c: CycleRow) => d >= c.start_date && d <= c.end_date;
  const sumIn = (rows: { amount_cents: number; date: string }[], c: CycleRow) => rows.filter((r) => inRange(r.date, c)).reduce((t, r) => t + r.amount_cents, 0);
  const breakdowns: Breakdown[] = cycles.map((c) =>
    breakdown({
      cycle: c,
      items: items.filter((i) => i.cycle_id === c.id),
      transactions: transactions.filter((t) => t.cycle_id === c.id),
      toReserves: sumIn(allocRes.data ?? [], c),
    }),
  );

  // Judge the cycle you're in once it's half done and has spending in it;
  // before that, the last full cycle says more.
  const current = breakdowns.find((b) => inRange(today, cycles.find((c) => c.id === b.id)!)) ?? breakdowns[breakdowns.length - 1];
  const ended = breakdowns.filter((b) => b.end < today).reverse();
  const cur = cycles.find((c) => c.id === current.id)!;
  const halfDone = daysInclusive(cur.start_date, today) / daysInclusive(cur.start_date, cur.end_date) >= 0.5;
  const fallback = halfDone && spending(current) > 0 ? current : ended[0] ?? current;
  const { cycle: wanted } = await searchParams;
  const basis = breakdowns.find((b) => b.id === wanted) ?? fallback;
  const isCurrent = basis.id === current.id;
  const label = `${basis.name}${isCurrent ? " so far" : ""}`;

  const reserves = reservesRes.data ?? [];
  const fund = emergencyPots(reserves).reduce((t, r) => t + r.balance_cents, 0);
  const essentials = monthlyEssentials(recurring, today);
  const tips = improvements({
    basis,
    ended: ended.filter((b) => b.id !== basis.id || !isCurrent),
    emergency: essentials > 0 ? { months: fund / essentials, target: TARGET_MONTHS } : null,
    takeHome: sumIn(incomeRes.data ?? [], cycles.find((c) => c.id === basis.id)!),
  });

  const catRows = basis.categories.map((c) => {
    const cat = categoryByKey(c.key)!;
    return { key: c.key, label: cat.label, group: cat.group, icon: cat.icon, cents: c.cents };
  });
  const growth = savingsGrowth(breakdowns).map((g) => ({ ...g, short: shortName(g.name) }));
  const reservesTotal = reserves.reduce((t, r) => t + r.balance_cents, 0);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl leading-tight">Insights</h1>
        <p className="mt-1 text-muted">Where your money went and what to do better.</p>
      </header>

      <nav className="chips" aria-label="Cycle">
        {breakdowns
          .slice(-4)
          .reverse()
          .map((b) => (
            <Link key={b.id} href={`/insights?cycle=${b.id}`} className="chip" aria-current={b.id === basis.id ? "page" : undefined} scroll={false}>
              {shortName(b.name)} {b.name.slice(-4)}
              {b.id === current.id && <span className="chip-note">so far</span>}
            </Link>
          ))}
      </nav>

      <section className="card" aria-labelledby="guide-title" data-tour="insights-guide">
        <h2 id="guide-title" className="font-semibold">Needs, wants, savings</h2>
        <p className="mb-3 text-sm text-muted">
          {label}: <Money cents={livedOn(basis)} /> lived on{basis.business > 0 && <>, plus <Money cents={basis.business} /> business costs (left out)</>}.
        </p>
        {livedOn(basis) > 0 ? (
          <GuideBar needs={basis.needs} wants={basis.wants} savings={basis.savings} caption={`Needs, wants and savings in ${label}`} />
        ) : (
          <p className="text-muted">Nothing spent or saved yet.</p>
        )}
      </section>

      <section aria-labelledby="improve-title" data-tour="insights-improve">
        <h2 id="improve-title" className="section-title mb-2">Where to improve</h2>
        {tips.length === 0 ? (
          <div className="card tip-card">
            <span aria-hidden className="icon-tile tone-good h-10 w-10">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <div>
              <p className="font-semibold">On track</p>
              <p className="text-sm text-muted">{label} is within the 50/30/20 guide and your envelopes held.</p>
            </div>
          </div>
        ) : (
          <ol className="list-card">
            {tips.map((t) => (
              <li key={t.key} className="relative py-3">
                <div className="tip-card">
                  <span aria-hidden className={`icon-tile ${TONE_ICON[t.tone].tone} h-10 w-10`}>
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={TONE_ICON[t.tone].d} /></svg>
                  </span>
                  <span className="min-w-0">
                    {/* The whole row opens the tip; "Why?" sits above that link. */}
                    <Link href={t.href} className="block font-semibold after:absolute after:inset-0">{t.title}</Link>
                    <span className="block text-sm text-muted">{t.body}</span>
                    <details className="tip-why relative z-10 mt-1 text-xs text-muted">
                      <summary>Why?</summary>
                      <p className="mt-1">{t.source}</p>
                    </details>
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="card" id="where" aria-labelledby="where-title">
        <h2 id="where-title" className="font-semibold">Where it went</h2>
        <p className="mb-3 text-sm text-muted">{label}: <Money cents={spending(basis)} /> on bills and spending</p>
        {catRows.length ? <CategoryBars rows={catRows} caption={`Spending by category in ${label}`} /> : <p className="text-muted">No spending yet.</p>}
      </section>

      {breakdowns.length > 1 && (
        <section className="card" aria-labelledby="cycles-title">
          <h2 id="cycles-title" className="mb-3 font-semibold">Spending per cycle</h2>
          <CycleColumns
            caption="Spending per cycle"
            cycles={breakdowns.map((b) => ({ name: b.name, short: shortName(b.name), need: b.needs, want: b.wants, business: b.business, current: b.id === current.id }))}
          />
        </section>
      )}

      <section className="card" aria-labelledby="growth-title">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="growth-title" className="font-semibold">Money put away</h2>
          <span className="text-sm text-muted">In reserves now: <Money cents={reservesTotal} className="font-semibold text-text" /></span>
        </div>
        {growth.some((g) => g.saved > 0) ? (
          <GrowthLine points={growth} caption="Money put away, running total" />
        ) : (
          <p className="text-muted">Tick a saving off or allocate to a reserve and it shows here.</p>
        )}
        <p className="mt-2 text-xs text-muted">Savings ticked off plus money moved into reserves, added up cycle by cycle.</p>
      </section>

      <p className="text-xs text-muted">
        Categories follow Stats SA&apos;s CPI groups (COICOP). Guides: 50/30/20 (Warren &amp; Tyagi), the 20/10 debt rule (Experian, Chase), six months&apos; emergency fund for variable income (Sanlam).
      </p>
    </div>
  );
}
