import Link from "next/link";
import { markBillsPaid } from "@/app/(app)/cycles/actions";
import type { AttentionItem } from "@/lib/attention";
import { ActionForm } from "./ActionForm";
import { SubmitButton } from "./SubmitButton";

const ICON = {
  bad: "M12 8v5M12 16.5v.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0z",
  warn: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  info: "M12 16v-4M12 8h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
} as const;

/** The short list of things on Today that need a tap or a look. */
export function AttentionList({ items, cycleId }: { items: AttentionItem[]; cycleId: string }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="attention-title">
      <div className="section-head">
        <h2 id="attention-title" className="section-title">Needs attention</h2>
        <span className="pill pill-warn">{items.length}</span>
      </div>
      <ul className="list-card">
        {items.map((a) => (
          <li key={`${a.kind}-${a.title}`} className="row items-start py-3">
            <span aria-hidden className={`icon-tile tone-${a.tone}`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d={ICON[a.tone]} />
              </svg>
            </span>
            <div className="min-w-0 flex-1 space-y-1 pt-0.5">
              <p className="font-medium">
                {a.href ? <Link href={a.href} className="link tap">{a.title}</Link> : a.title}
              </p>
              {a.detail && <p className="text-sm text-muted">{a.detail}</p>}
              {a.itemIds && (
                <ActionForm action={markBillsPaid}>
                  <input type="hidden" name="cycle_id" value={cycleId} />
                  <input type="hidden" name="ids" value={a.itemIds.join(",")} />
                  <SubmitButton className="btn btn-secondary btn-sm mt-1" pending="Ticking…">
                    {a.itemIds.length === 1 ? "Mark paid" : `Mark all ${a.itemIds.length} paid`}
                  </SubmitButton>
                </ActionForm>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
