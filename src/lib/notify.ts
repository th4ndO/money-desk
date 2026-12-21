import { type ISODate, addDays, daysInclusive, formatShortDate, parseISODate } from "./dates";
import { formatZAR } from "./money";

/** What push_digest returns for one person. */
export interface DigestFacts {
  cycle: { name: string; start_date: ISODate; end_date: ISODate } | null;
  /** Unpaid bills and savings due up to tomorrow, oldest first. */
  bills: { name: string; due_date: ISODate; cents: number }[];
  /** The latest ended cycle that's still open. */
  unclosed: string | null;
  last_entry: ISODate | null;
  bank_on: ISODate | null;
  /** Today's plans not yet ticked off or skipped. Missing before the day-plans digest. */
  plans?: { name: string; cents: number }[];
  /** Earlier plans in open cycles still waiting to be ticked off or skipped. */
  plans_earlier?: number;
}

export interface NotifyPrefs {
  /** Names and amounts on the lock screen; off shows counts only. */
  details: boolean;
  bills: boolean;
  log: boolean;
  bank: boolean;
  /** Today's day plans. Missing (treated as on) before the setting existed. */
  plans?: boolean;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Where tapping it opens. */
  url: string;
  tag: string;
}

/** Days quiet before the "catch up" nudge. */
export const QUIET_DAYS = 3;

const isSunday = (day: ISODate) => {
  const { y, m, d } = parseISODate(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
};
const daysBetween = (from: ISODate, to: ISODate) => daysInclusive(from, to) - 1;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The day's message, or null when there's nothing worth a notification. */
export function composeDigest(f: DigestFacts, prefs: NotifyPrefs, today: ISODate): PushMessage | null {
  const lines: { text: string; url: string }[] = [];

  if (f.cycle && f.cycle.start_date === today) {
    lines.push({ text: `${f.cycle.name} starts today. Record what came in and give it jobs.`, url: "/income" });
  }

  if (prefs.bills && f.bills.length > 0) {
    const tomorrow = addDays(today, 1);
    const when = (d: ISODate) => (d === today ? "today" : d === tomorrow ? "tomorrow" : `since ${formatShortDate(d)}`);
    if (prefs.details) {
      const shown = f.bills.slice(0, 3).map((b) => `${b.name} ${formatZAR(b.cents)} ${b.due_date < today ? "overdue" : "due"} ${when(b.due_date)}`);
      const more = f.bills.length - shown.length;
      lines.push({ text: shown.join(", ") + (more > 0 ? `, and ${plural(more, "more", "more")}` : "") + ".", url: "/" });
    } else {
      const overdue = f.bills.filter((b) => b.due_date < today).length;
      const dueToday = f.bills.filter((b) => b.due_date === today).length;
      const dueTomorrow = f.bills.length - overdue - dueToday;
      const parts = [
        overdue && `${plural(overdue, "bill", "bills")} overdue`,
        dueToday && `${plural(dueToday, "bill", "bills")} due today`,
        dueTomorrow && `${plural(dueTomorrow, "bill", "bills")} due tomorrow`,
      ].filter(Boolean);
      lines.push({ text: `${parts.join(", ")}.`.replace(/^./, (c) => c.toUpperCase()), url: "/" });
    }
  }

  const plans = f.plans ?? [];
  const earlier = f.plans_earlier ?? 0;
  if (prefs.plans !== false && (plans.length > 0 || earlier > 0)) {
    const parts: string[] = [];
    if (plans.length > 0) {
      if (prefs.details) {
        const shown = plans.slice(0, 3).map((p) => `${p.name} ${formatZAR(p.cents)}`);
        const more = plans.length - shown.length;
        parts.push(`Planned today: ${shown.join(", ")}${more > 0 ? `, and ${more} more` : ""}.`);
      } else {
        parts.push(`${plural(plans.length, "thing", "things")} planned today.`.replace(/^./, (c) => c.toUpperCase()));
      }
    }
    if (earlier > 0) parts.push(`${plural(earlier, "earlier plan", "earlier plans")} to tick off or skip.`.replace(/^./, (c) => c.toUpperCase()));
    lines.push({ text: parts.join(" "), url: "/plan" });
  }

  if (prefs.log && f.cycle && daysBetween(f.cycle.start_date, today) >= QUIET_DAYS) {
    const since = f.last_entry && f.last_entry > f.cycle.start_date ? f.last_entry : f.cycle.start_date;
    const quiet = daysBetween(since, today);
    if (quiet >= QUIET_DAYS) lines.push({ text: `Nothing logged for ${quiet} days. Take a minute to catch up.`, url: "/#log" });
  }

  if (prefs.bank && isSunday(today) && (!f.bank_on || daysBetween(f.bank_on, today) >= 7)) {
    lines.push({ text: "Time for your weekly bank check.", url: "/#bank" });
  }

  // An ended cycle left open: mention it on Sundays and in the new cycle's first days, not every day.
  if (f.unclosed && f.cycle && (isSunday(today) || daysBetween(f.cycle.start_date, today) < 3)) {
    lines.push({ text: `${f.unclosed} has ended. Close it to carry over what's left.`, url: "/cycles" });
  }

  if (lines.length === 0) return null;
  return { title: "Money Desk", body: lines.map((l) => l.text).join("\n"), url: lines[0].url, tag: "money-desk-daily" };
}
