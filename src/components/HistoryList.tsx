"use client";

import Link from "next/link";
import { deleteTransaction } from "@/app/(app)/cycles/actions";
import { undoAllocation } from "@/app/(app)/allocate/actions";
import { deleteIncome } from "@/app/(app)/income/actions";
import { categoryByKey } from "@/lib/categories";
import { formatShortDate } from "@/lib/dates";
import { type HistoryEntry, signedAmount } from "@/lib/history";
import { ActionForm } from "./ActionForm";
import { SubmitButton } from "./SubmitButton";

const UNDO = {
  allocation: { action: undoAllocation, label: "Undo", confirm: "Undo this allocation? The money goes back to Ready to allocate." },
  transaction: { action: deleteTransaction, label: "Delete", confirm: "Delete this entry?" },
  income: { action: deleteIncome, label: "Delete", confirm: "Delete this income? Anything allocated from it stays allocated." },
} as const;

const TONE: Record<HistoryEntry["type"], string> = {
  income: "text-good",
  refund: "text-good",
  allocation: "text-accent",
  spend: "",
  lend: "text-warn",
  bill: "",
};

const ICON: Record<HistoryEntry["type"], { d: string; tone: string }> = {
  income: { d: "M12 4v12M6 10l6 6 6-6M5 20h14", tone: "tone-good" },
  refund: { d: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3", tone: "tone-good" },
  allocation: { d: "M5 12h14M13 6l6 6-6 6", tone: "tone-info" },
  spend: { d: "M6 7h12l-1 13H7zM9 7a3 3 0 0 1 6 0", tone: "tone-plain" },
  lend: { d: "M7 17 17 7M9 7h8v8", tone: "tone-warn" },
  bill: { d: "M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21zM10 8h4M10 12h4", tone: "tone-plain" },
};

/** Money movements grouped by day, each with Undo/Delete where that makes sense. */
export function HistoryList({ entries, empty = "Nothing yet.", plain = false }: { entries: HistoryEntry[]; empty?: string; plain?: boolean }) {
  if (entries.length === 0) return <p className="text-muted">{empty}</p>;
  const days: { date: string; items: HistoryEntry[] }[] = [];
  for (const e of entries) {
    const last = days[days.length - 1];
    if (last && last.date === e.date) last.items.push(e);
    else days.push({ date: e.date, items: [e] });
  }
  return (
    <div className="space-y-4">
      {days.map((day) => (
        <section key={day.date} aria-label={formatShortDate(day.date)}>
          <p className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-muted uppercase">{formatShortDate(day.date)}</p>
          <ul className={plain ? "" : "list-card"}>
            {day.items.map((e) => {
              const undo = e.undo ? UNDO[e.undo] : null;
              const cat = categoryByKey(e.category);
              const icon = cat ? { d: cat.icon, tone: ICON[e.type].tone } : ICON[e.type];
              return (
                <li key={e.key} className="row py-3">
                  <span aria-hidden className={`icon-tile h-9 w-9 ${icon.tone}`}>
                    <svg viewBox="0 0 24 24" className="h-[1.125rem] w-[1.125rem]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={icon.d} />
                    </svg>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{e.title}</p>
                    <p className="truncate text-sm text-muted">
                      {cat && `${cat.label} · `}
                      {e.detail}
                      {e.cycleId && e.type !== "income" && (
                        <>
                          {" · "}
                          <Link href={`/cycles/${e.cycleId}`} className="underline underline-offset-2">open</Link>
                        </>
                      )}
                    </p>
                  </div>
                  <span className={`money whitespace-nowrap font-semibold ${TONE[e.type]}`}>{signedAmount(e)}</span>
                  {undo && (
                    <ActionForm action={undo.action} confirm={undo.confirm}>
                      <input type="hidden" name="id" value={e.id} />
                      <SubmitButton className="btn btn-quiet btn-sm" aria-label={`${undo.label}: ${e.title}`}>{undo.label}</SubmitButton>
                    </ActionForm>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
