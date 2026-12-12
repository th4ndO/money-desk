import { type ISODate, addDays, formatShortDate } from "./dates";
import { formatZAR } from "./money";
import type { EnvelopeSummary } from "./summary";
import type { CycleItemRow } from "./types";

/**
 * The short "Needs attention" list at the top of Today: things that are
 * easy to forget and cost money or accuracy when they are. Worked out from
 * the page's own data; nothing here is stored.
 */
export type AttentionKind = "overdue" | "due-soon" | "envelope-over" | "envelope-low" | "close-previous" | "quiet";

export interface AttentionItem {
  kind: AttentionKind;
  tone: "bad" | "warn" | "info";
  title: string;
  detail?: string;
  href?: string;
  /** Overdue bills only: ticked together by "Mark all paid". */
  itemIds?: string[];
}

export interface AttentionInput {
  today: ISODate;
  cycle: { start_date: ISODate; end_date: ISODate };
  items: readonly Pick<CycleItemRow, "id" | "name" | "kind" | "paid" | "due_date" | "planned_cents">[];
  envelopes: readonly EnvelopeSummary[];
  daysLeft: number;
  /** The cycle before this one, when it has ended and is still open. */
  unclosedPrevious: { id: string; name: string } | null;
  /** The day anything (spending, income) was last recorded, in Johannesburg. */
  lastEntryOn: ISODate | null;
}

const SOON_DAYS = 3;
const QUIET_DAYS = 7;

const names = (list: { name: string }[]) =>
  list.length <= 3 ? joinNames(list.map((b) => b.name)) : `${list.slice(0, 2).map((b) => b.name).join(", ")} and ${list.length - 2} more`;

function joinNames(n: string[]) {
  return n.length < 2 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}

export function needsAttention(i: AttentionInput): AttentionItem[] {
  const out: AttentionItem[] = [];
  const dated = i.items.filter((x) => x.kind !== "envelope" && !x.paid && x.due_date);

  const overdue = dated.filter((b) => b.due_date! < i.today).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  if (overdue.length) {
    const total = overdue.reduce((s, b) => s + b.planned_cents, 0);
    out.push({
      kind: "overdue",
      tone: "bad",
      title: overdue.length === 1 ? `${overdue[0].name} was due ${formatShortDate(overdue[0].due_date!)}` : `${overdue.length} bills were due before today`,
      detail: `${overdue.length === 1 ? "" : `${names(overdue)}: `}${formatZAR(total)}. Already paid? Tick ${overdue.length === 1 ? "it" : "them"} off.`,
      itemIds: overdue.map((b) => b.id),
    });
  }

  const soonEnd = addDays(i.today, SOON_DAYS);
  const soon = dated.filter((b) => b.due_date! >= i.today && b.due_date! <= soonEnd).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  const when = (d: ISODate) => (d === i.today ? "today" : d === addDays(i.today, 1) ? "tomorrow" : formatShortDate(d));
  if (soon.length === 1) {
    const [b] = soon;
    out.push({ kind: "due-soon", tone: "warn", title: `${b.name} is due ${when(b.due_date!)}`, detail: formatZAR(b.planned_cents) });
  } else if (soon.length > 1) {
    out.push({
      kind: "due-soon",
      tone: "warn",
      title: `${soon.length} bills due in the next ${SOON_DAYS} days`,
      detail: soon.map((b) => `${b.name} ${when(b.due_date!)} (${formatZAR(b.planned_cents)})`).join(", "),
    });
  }

  for (const e of i.envelopes) {
    if (e.remaining < 0) {
      out.push({ kind: "envelope-over", tone: "bad", title: `${e.name} is ${formatZAR(-e.remaining)} over`, detail: "Move money in from another envelope or from Ready to allocate.", href: "/allocate" });
    } else if (e.planned > 0 && e.remaining > 0 && e.remaining <= e.planned * 0.2 && i.daysLeft > SOON_DAYS) {
      out.push({ kind: "envelope-low", tone: "warn", title: `${e.name}: ${formatZAR(e.remaining)} left`, detail: `That has to last ${i.daysLeft} days.` });
    }
  }

  if (i.unclosedPrevious) {
    const month = i.unclosedPrevious.name.split(" ")[0];
    out.push({
      kind: "close-previous",
      tone: "info",
      title: `${month} has ended`,
      detail: "Look over how it went and close it, so nothing more lands in it by mistake.",
      href: `/cycles/${i.unclosedPrevious.id}`,
    });
  }

  const quietSince = i.lastEntryOn ?? i.cycle.start_date;
  if (quietSince <= addDays(i.today, -QUIET_DAYS) && i.today >= addDays(i.cycle.start_date, QUIET_DAYS)) {
    out.push({
      kind: "quiet",
      tone: "info",
      title: i.lastEntryOn ? `Nothing logged since ${formatShortDate(i.lastEntryOn)}` : "Nothing logged this cycle yet",
      detail: "Catch up in one step: type your bank balance into Check against bank.",
      href: "#bank",
    });
  }
  return out;
}
