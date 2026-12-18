import { type CategoryGroup, categoryByKey, categoryForEntry, categoryForItem } from "./categories";
import type { ISODate } from "./dates";
import { formatZAR, type Cents } from "./money";
import { summariseCycle } from "./summary";
import type { CycleItemRow, CycleRow, TransactionRow } from "./types";

/**
 * Where the money went in a cycle, and what to do better. The benchmarks:
 *
 * - 50/30/20 (Warren & Tyagi, "All Your Worth", 2005): of the money you
 *   live on, about half to needs, at most 30% to wants, at least 20% saved.
 *   Business costs are left out: for a freelancer they're the cost of
 *   earning, not living.
 * - 20/10 rule (Experian; Chase): debt repayments under 10% of take-home.
 * - Emergency fund: 3–6 months of essentials, the full 6 when income
 *   varies (Sanlam, 2026).
 * - Nudges are kept few: constant budget feedback can backfire (CEPR), so
 *   at most four, biggest first.
 */

export const GUIDE = { needs: 0.5, wants: 0.3, savings: 0.2 } as const;
export const DEBT_SHARE_MAX = 0.1;
export const UNPLANNED_SHARE_MAX = 0.1;
export const MAX_TIPS = 4;

export interface Breakdown {
  id: string;
  name: string;
  start: ISODate;
  end: ISODate;
  /** Spending per category, biggest first (net of money back). */
  categories: { key: string; cents: Cents }[];
  needs: Cents;
  wants: Cents;
  business: Cents;
  /** Savings items paid plus money moved into reserves during the cycle. */
  savings: Cents;
  /** Spending outside any envelope (not bills). */
  unplanned: Cents;
  envelopes: { name: string; planned: Cents; out: Cents }[];
}

/** Needs + wants + savings: the money you lived on (business left out). */
export const livedOn = (b: Pick<Breakdown, "needs" | "wants" | "savings">) => b.needs + b.wants + b.savings;
export const spending = (b: Pick<Breakdown, "needs" | "wants" | "business">) => b.needs + b.wants + b.business;

export function breakdown(opts: {
  cycle: Pick<CycleRow, "id" | "name" | "start_date" | "end_date" | "pocket_cents">;
  items: readonly CycleItemRow[];
  transactions: readonly Pick<TransactionRow, "id" | "cycle_item_id" | "amount_cents" | "note" | "kind" | "repays_id" | "category">[];
  /** Money moved into reserves during the cycle. */
  toReserves?: Cents;
}): Breakdown {
  const { cycle, items, transactions } = opts;
  const byKey = new Map<string, Cents>();
  const add = (key: string, cents: Cents) => byKey.set(key, (byKey.get(key) ?? 0) + cents);
  const itemById = new Map(items.map((i) => [i.id, i]));
  let savings = opts.toReserves ?? 0;
  let unplanned = 0;

  for (const i of items) {
    if (i.kind === "envelope" || !i.paid) continue;
    const cents = i.actual_cents ?? i.planned_cents;
    if (i.kind === "saving") savings += cents;
    else add(categoryForItem(i.name, i.category), cents);
  }
  for (const t of transactions) {
    const kind = t.kind ?? "spend";
    // Loans aren't spending, and neither are repayments of them.
    if (kind === "lend" || t.repays_id) continue;
    const item = t.cycle_item_id ? itemById.get(t.cycle_item_id) : undefined;
    const key = categoryForEntry(t, item ? { name: item.name, category: item.category } : null);
    const cents = kind === "refund" ? -t.amount_cents : t.amount_cents;
    add(key, cents);
    if (!t.cycle_item_id) unplanned += cents;
  }

  const groups: Record<CategoryGroup, Cents> = { need: 0, want: 0, business: 0 };
  const categories = [...byKey.entries()]
    .map(([key, cents]) => ({ key, cents: Math.max(0, cents) }))
    .filter((c) => c.cents > 0)
    .sort((a, b) => b.cents - a.cents);
  for (const c of categories) groups[categoryByKey(c.key)?.group ?? "want"] += c.cents;

  const s = summariseCycle(cycle, items, transactions, cycle.end_date);
  return {
    id: cycle.id,
    name: cycle.name,
    start: cycle.start_date,
    end: cycle.end_date,
    categories,
    needs: groups.need,
    wants: groups.want,
    business: groups.business,
    savings,
    unplanned: Math.max(0, unplanned),
    envelopes: s.envelopes.map((e) => ({ name: e.name, planned: e.planned, out: e.spent + e.lent - e.repaidFromEarlier })),
  };
}

export interface Tip {
  key: string;
  tone: "warn" | "info";
  title: string;
  body: string;
  source: string;
  href: string;
  /** Higher first. */
  score: number;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/**
 * Up to four things to improve, biggest first. `basis` is the cycle judged
 * (the last full one, usually); `ended` are recent full cycles, newest first.
 */
export function improvements(opts: {
  basis: Breakdown;
  ended: readonly Breakdown[];
  /** Emergency fund in months of essentials, and the target. */
  emergency: { months: number; target: number } | null;
  /** Income received during the basis cycle, if any. */
  takeHome: Cents;
}): Tip[] {
  const { basis, ended, emergency, takeHome } = opts;
  const tips: Tip[] = [];
  const total = livedOn(basis);

  if (total > 0) {
    const saved = basis.savings / total;
    if (saved < GUIDE.savings) {
      const gap = Math.ceil((GUIDE.savings * total - basis.savings) / 100) * 100;
      tips.push({
        key: "savings",
        tone: "warn",
        title: `Save ${formatZAR(gap)} more a cycle`,
        body: `You saved ${pct(saved)} of what you lived on in ${basis.name}. The 50/30/20 guide aims for 20%.`,
        source: "50/30/20 rule (Warren & Tyagi)",
        href: "/split",
        score: (GUIDE.savings - saved) * 100,
      });
    }
    const wants = basis.wants / total;
    if (wants > GUIDE.wants) {
      const over = basis.wants - GUIDE.wants * total;
      const top = basis.categories.filter((c) => categoryByKey(c.key)?.group === "want").slice(0, 2);
      tips.push({
        key: "wants",
        tone: "warn",
        title: `Wants took ${pct(wants)}`,
        body: `${formatZAR(over)} over the 30% guide in ${basis.name}.${top.length ? ` Biggest: ${top.map((c) => `${categoryByKey(c.key)!.label} ${formatZAR(c.cents)}`).join(", ")}.` : ""}`,
        source: "50/30/20 rule (Warren & Tyagi)",
        href: "/insights#where",
        score: (wants - GUIDE.wants) * 100,
      });
    }
  }

  const debt = basis.categories.find((c) => c.key === "debt")?.cents ?? 0;
  const debtBase = takeHome > 0 ? takeHome : total;
  if (debt > 0 && debtBase > 0 && debt / debtBase > DEBT_SHARE_MAX) {
    const share = debt / debtBase;
    tips.push({
      key: "debt",
      tone: "warn",
      title: `Debt repayments are ${pct(share)} of ${takeHome > 0 ? "income" : "spending"}`,
      body: `${formatZAR(debt)} in ${basis.name}. Lenders' 20/10 rule keeps repayments under 10% of take-home. Extra rands on it end it sooner.`,
      source: "20/10 rule (Experian, Chase)",
      href: "/split",
      score: (share - DEBT_SHARE_MAX) * 100,
    });
  }

  if (emergency && emergency.months < emergency.target) {
    const m = Math.floor(emergency.months * 10) / 10;
    tips.push({
      key: "emergency",
      tone: emergency.months < 1 ? "warn" : "info",
      title: `Emergency fund: ${m} of ${emergency.target} months`,
      body: "With freelance income, aim for six months of essentials you can reach at once. Build it before investing.",
      source: "Emergency fund guidance (Sanlam)",
      href: "/reserves",
      score: (1 - emergency.months / emergency.target) * 25,
    });
  }

  // Envelopes that run over again and again are planned too low.
  const recent = ended.slice(0, 3);
  if (recent.length >= 2) {
    const names = new Set(recent.flatMap((b) => b.envelopes.map((e) => e.name)));
    for (const name of names) {
      const rows = recent.map((b) => b.envelopes.find((e) => e.name === name)).filter((e): e is Breakdown["envelopes"][number] => !!e);
      const over = rows.filter((e) => e.out > e.planned);
      if (over.length >= 2) {
        const avg = Math.ceil(rows.reduce((t, e) => t + e.out, 0) / rows.length / 100) * 100;
        tips.push({
          key: `envelope:${name}`,
          tone: "info",
          title: `${name} ran over ${over.length} of ${rows.length} cycles`,
          body: `You spend about ${formatZAR(avg)}; plan that on Recurring so the plan matches real life.`,
          source: "Realistic budgets cut spending (St Andrews, J. Consumer Research)",
          href: "/recurring",
          score: 8 + over.length,
        });
      }
    }
  }

  const spent = spending(basis);
  if (spent > 0 && basis.unplanned / spent > UNPLANNED_SHARE_MAX) {
    tips.push({
      key: "unplanned",
      tone: "info",
      title: `${formatZAR(basis.unplanned)} spent outside envelopes`,
      body: `${pct(basis.unplanned / spent)} of ${basis.name}'s spending had no envelope. Plan it on the Plan page or give it an envelope.`,
      source: "Budget tracking",
      href: "/plan",
      score: (basis.unplanned / spent - UNPLANNED_SHARE_MAX) * 50,
    });
  }

  const subs = basis.categories.find((c) => c.key === "fun")?.cents ?? 0;
  if (total > 0 && subs / total > 0.03) {
    tips.push({
      key: "subscriptions",
      tone: "info",
      title: `Fun and subscriptions: ${formatZAR(subs)}`,
      body: `About ${formatZAR(subs * 12)} a year at this rate. Cancel what you haven't used this month.`,
      source: "Spending review",
      href: "/recurring",
      score: 3,
    });
  }

  return tips.sort((a, b) => b.score - a.score).slice(0, MAX_TIPS);
}

/** Running total of money put away, cycle by cycle (oldest first). */
export function savingsGrowth(cycles: readonly Pick<Breakdown, "name" | "end" | "savings">[]): { name: string; end: ISODate; saved: Cents; total: Cents }[] {
  let total = 0;
  return [...cycles]
    .sort((a, b) => a.end.localeCompare(b.end))
    .map((c) => {
      total += c.savings;
      return { name: c.name, end: c.end, saved: c.savings, total };
    });
}
