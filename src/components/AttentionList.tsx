import Link from "next/link";
import type { ReactNode } from "react";
import { carryOverLeftover, markBillsPaid } from "@/app/(app)/cycles/actions";
import type { AttentionItem } from "@/lib/attention";
import { formatZAR } from "@/lib/money";
import { ActionForm } from "./ActionForm";
import { SubmitButton } from "./SubmitButton";

const ICON = {
  bad: "M12 8v5M12 16.5v.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0z",
  warn: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  info: "M12 16v-4M12 8h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  money: "M12 5v14M5 12h14",
} as const;

type Tone = "bad" | "warn" | "info";
const RANK: Record<Tone, number> = { bad: 0, warn: 1, info: 2 };

interface Row {
  key: string;
  tone: Tone;
  icon?: keyof typeof ICON;
  title: ReactNode;
  detail?: string;
  action?: ReactNode;
}

/** Money waiting for a decision on Today; each becomes one row of the list. */
export interface TodoMoney {
  cycleId: string;
  /** Ready to allocate: positive waits for a job, negative is over-allocated. */
  ready: number;
  /** How much of this cycle's plan has no money behind it yet. */
  unfunded: number;
  /** What the previous cycle left, and whether it can still be carried over. */
  leftover: { cycleId: string; name: string; left: number; carried: boolean } | null;
}

/**
 * Everything on Today that wants a tap, in one list, the most urgent first:
 * bills, envelopes, money waiting for a job, last month's leftover.
 */
export function AttentionList({ items, cycleId, money }: { items: AttentionItem[]; cycleId: string; money?: TodoMoney }) {
  const rows: Row[] = items.map((a) => ({
    key: `${a.kind}-${a.title}`,
    tone: a.tone,
    title: a.href ? <Link href={a.href} className="link tap">{a.title}</Link> : a.title,
    detail: a.detail,
    action: a.itemIds && (
      <ActionForm action={markBillsPaid}>
        <input type="hidden" name="cycle_id" value={cycleId} />
        <input type="hidden" name="ids" value={a.itemIds.join(",")} />
        <SubmitButton className="btn btn-secondary btn-sm" pending="Ticking…">
          {a.itemIds.length === 1 ? "Mark paid" : `Mark all ${a.itemIds.length} paid`}
        </SubmitButton>
      </ActionForm>
    ),
  }));

  if (money) {
    const allocate = `/allocate?cycle=${money.cycleId}`;
    if (money.ready < 0) {
      rows.push({
        key: "over-allocated",
        tone: "bad",
        title: `Over-allocated by ${formatZAR(-money.ready)}`,
        detail: "More was given jobs than came in.",
        action: <Link href={allocate} className="btn btn-secondary btn-sm">Review</Link>,
      });
    } else if (money.ready > 0) {
      rows.push({
        key: "ready",
        tone: "info",
        icon: "money",
        title: `${formatZAR(money.ready)} ready to allocate`,
        action: <Link href={allocate} className="btn btn-primary btn-sm">Allocate</Link>,
      });
    }
    if (money.unfunded > 0) {
      rows.push({
        key: "unfunded",
        tone: "warn",
        title: `${formatZAR(money.unfunded)} of the plan isn't funded`,
        action: <Link href={allocate} className="btn btn-secondary btn-sm">Fund it</Link>,
      });
    }
    const l = money.leftover;
    if (l && l.left > 0 && !l.carried) {
      rows.push({
        key: "leftover",
        tone: "info",
        icon: "money",
        title: `Left over from ${l.name.split(" ")[0]}: ${formatZAR(l.left)}`,
        action: (
          <ActionForm action={carryOverLeftover}>
            <input type="hidden" name="cycle_id" value={l.cycleId} />
            <SubmitButton className="btn btn-secondary btn-sm" pending="Moving…">Add to Ready to allocate</SubmitButton>
          </ActionForm>
        ),
      });
    } else if (l && l.left < 0) {
      rows.push({ key: "went-over", tone: "warn", title: `${l.name.split(" ")[0]} went over by ${formatZAR(-l.left)}` });
    }
  }

  if (rows.length === 0) return null;
  // Stable: rows of the same urgency keep the order they were added in.
  rows.sort((a, b) => RANK[a.tone] - RANK[b.tone]);

  return (
    <section aria-labelledby="attention-title" data-tour="today-todo">
      <div className="section-head">
        <h2 id="attention-title" className="section-title">To do</h2>
        <span className="pill pill-warn">{rows.length}</span>
      </div>
      <ul className="list-card">
        {rows.map((r) => (
          <li key={r.key} className="row items-start py-3">
            <span aria-hidden className={`icon-tile tone-${r.tone}`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d={ICON[r.icon ?? r.tone]} />
              </svg>
            </span>
            <div className="min-w-0 flex-1 space-y-1 pt-0.5">
              <p className="font-medium">{r.title}</p>
              {r.detail && <p className="text-sm text-muted">{r.detail}</p>}
              {r.action && <div className="pt-1">{r.action}</div>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
