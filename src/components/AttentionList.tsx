import Link from "next/link";
import { markBillsPaid } from "@/app/(app)/cycles/actions";
import type { AttentionItem } from "@/lib/attention";
import { ActionForm } from "./ActionForm";
import { SubmitButton } from "./SubmitButton";

const DOT = { bad: "bg-bad", warn: "bg-warn", info: "bg-accent" } as const;

/** The short list of things on Today that need a tap or a look. */
export function AttentionList({ items, cycleId }: { items: AttentionItem[]; cycleId: string }) {
  if (items.length === 0) return null;
  return (
    <section className="card space-y-1" aria-labelledby="attention-title">
      <h2 id="attention-title" className="section-title">Needs attention</h2>
      <ul>
        {items.map((a) => (
          <li key={`${a.kind}-${a.title}`} className="row items-start">
            <span aria-hidden className={`mt-2 size-2 flex-none rounded-full ${DOT[a.tone]}`} />
            <div className="min-w-0 flex-1 space-y-1">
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
