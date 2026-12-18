import { categoryByKey, categoryForItem, suggestCategory } from "./categories";
import { daysInclusive, type ISODate } from "./dates";
import type { Cents } from "./money";

/**
 * Plan a day: the spends you expect, each earmarked from an envelope. A plan
 * moves no money until you tick it off, which logs a real entry. Until then
 * it is held back from the envelope's "free" amount so the rest of the app
 * doesn't offer the same rand twice.
 */

export interface DayPlanRow {
  id: string;
  cycle_id: string;
  cycle_item_id: string | null;
  date: ISODate;
  title: string;
  amount_cents: Cents;
  category: string | null;
  transaction_id: string | null;
  skipped: boolean;
  sort_order: number;
}

export type PlanState = "open" | "done" | "skipped";

export function planState(p: Pick<DayPlanRow, "transaction_id" | "skipped">): PlanState {
  return p.transaction_id ? "done" : p.skipped ? "skipped" : "open";
}

/** Still to happen: not logged, not skipped. */
export const isOpen = (p: Pick<DayPlanRow, "transaction_id" | "skipped">) => planState(p) === "open";

/** Open plans' total per envelope id ("" = unplanned), on or after `from`. */
export function earmarks(plans: readonly DayPlanRow[], from?: ISODate): Map<string, Cents> {
  const out = new Map<string, Cents>();
  for (const p of plans) {
    if (!isOpen(p) || (from && p.date < from)) continue;
    const k = p.cycle_item_id ?? "";
    out.set(k, (out.get(k) ?? 0) + p.amount_cents);
  }
  return out;
}

export interface EnvelopeChoice {
  id: string;
  name: string;
  category: string | null;
  remaining: Cents;
}

/**
 * The envelope a plan should come out of. In order: an envelope for the same
 * category (Checkers → Groceries), an envelope in the same group (a want like
 * eating out → Personal), then the envelope with the most left. Null only
 * when there are no envelopes, which means "unplanned".
 */
export function pickEnvelope(category: string | null, envelopes: readonly EnvelopeChoice[]): EnvelopeChoice | null {
  if (envelopes.length === 0) return null;
  const most = (list: readonly EnvelopeChoice[]) => list.reduce((a, b) => (b.remaining > a.remaining ? b : a));
  const cat = categoryByKey(category);
  // "Other" says nothing about where it belongs.
  if (cat && cat.key !== "other") {
    const same = envelopes.filter((e) => categoryForItem(e.name, e.category) === cat.key);
    if (same.length) return most(same);
    const group = envelopes.filter((e) => categoryByKey(categoryForItem(e.name, e.category))?.group === cat.group);
    if (group.length) return most(group);
  }
  return most(envelopes);
}

/** Category for a plan title, falling back to its envelope's. */
export function planCategory(title: string, envelope?: { name: string; category: string | null } | null): string {
  return suggestCategory(title) ?? (envelope ? categoryForItem(envelope.name, envelope.category) : "other");
}

/**
 * Room for one day: what's left in envelopes, less what's already planned
 * for earlier days, spread evenly over the days from `day` to the end.
 */
export function roomForDay(opts: {
  envelopeRemaining: Cents;
  plans: readonly DayPlanRow[];
  day: ISODate;
  today: ISODate;
  end: ISODate;
}): Cents {
  const { envelopeRemaining, plans, day, today, end } = opts;
  if (day > end) return 0;
  const before = plans.filter((p) => isOpen(p) && p.date >= today && p.date < day).reduce((t, p) => t + p.amount_cents, 0);
  const days = daysInclusive(day, end);
  return days > 0 ? Math.floor(Math.max(0, envelopeRemaining - before) / days) : 0;
}

export interface FrequentSpend {
  title: string;
  /** Typical amount: the median of past entries. */
  amount: Cents;
  cycleItemName: string | null;
  count: number;
}

/**
 * Things you log often (same note at least twice), most frequent first, so
 * planning a usual day is a couple of taps. Amount is the median, which a
 * single big one-off can't drag up.
 */
export function frequentSpends(
  entries: readonly { note: string | null; amount_cents: Cents; date: ISODate; envelope: string | null; kind?: string }[],
  limit = 6,
): FrequentSpend[] {
  const groups = new Map<string, { title: string; spellings: Map<string, number>; amounts: Cents[]; last: ISODate; envelopes: Map<string, number> }>();
  for (const e of entries) {
    if ((e.kind ?? "spend") !== "spend" || !e.note?.trim()) continue;
    const title = e.note.trim().replace(/\s+/g, " ");
    const key = title.toLocaleLowerCase("en-ZA");
    const g = groups.get(key) ?? { title, spellings: new Map<string, number>(), amounts: [] as Cents[], last: e.date, envelopes: new Map<string, number>() };
    g.spellings.set(title, (g.spellings.get(title) ?? 0) + 1);
    g.amounts.push(e.amount_cents);
    if (e.date > g.last) g.last = e.date;
    const env = e.envelope ?? "";
    g.envelopes.set(env, (g.envelopes.get(env) ?? 0) + 1);
    groups.set(key, g);
  }
  return [...groups.values()]
    .filter((g) => g.amounts.length >= 2)
    .sort((a, b) => b.amounts.length - a.amounts.length || b.last.localeCompare(a.last))
    .slice(0, limit)
    .map((g) => {
      const sorted = [...g.amounts].sort((a, b) => a - b);
      const mid = sorted.length >> 1;
      const median = sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
      const env = [...g.envelopes.entries()].sort((a, b) => b[1] - a[1])[0][0];
      // The spelling used most; "uber" reads better as "Uber".
      const spelled = [...g.spellings.entries()].sort((a, b) => b[1] - a[1] || (/^\p{Lu}/u.test(b[0]) ? 1 : 0) - (/^\p{Lu}/u.test(a[0]) ? 1 : 0))[0][0];
      const title = spelled.charAt(0).toLocaleUpperCase("en-ZA") + spelled.slice(1);
      return { title, amount: median, cycleItemName: env || null, count: g.amounts.length };
    });
}
