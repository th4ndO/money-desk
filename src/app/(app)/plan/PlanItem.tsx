"use client";

import { useOptimistic, useTransition } from "react";
import { deleteTransaction } from "@/app/(app)/cycles/actions";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { useToast } from "@/components/Toast";
import { type ActionResult, UNREACHABLE } from "@/lib/actions";
import { categoryByKey } from "@/lib/categories";
import { formatZAR } from "@/lib/money";
import { completePlan, deletePlan, skipPlan } from "./actions";

export interface PlanView {
  id: string;
  title: string;
  amount: number;
  category: string;
  envelope: string;
  state: "open" | "done" | "skipped";
  transactionId: string | null;
  /** What was actually logged, when that differs from the plan. */
  logged: number | null;
}

/**
 * One planned spend. Ticking it logs the spending for real (with Undo in the
 * toast); unticking deletes that entry and puts the plan back.
 */
export function PlanItem({ plan, readOnly }: { plan: PlanView; readOnly?: boolean }) {
  const [done, setDone] = useOptimistic(plan.state === "done");
  const [, start] = useTransition();
  const toast = useToast();
  const cat = categoryByKey(plan.category);
  const skipped = plan.state === "skipped";

  const run = (action: (p: ActionResult | null, fd: FormData) => Promise<ActionResult>, fields: Record<string, string>, next: boolean) =>
    start(async () => {
      setDone(next);
      const fd = new FormData();
      for (const [k, v] of Object.entries(fields)) fd.set(k, v);
      try {
        toast(await action(null, fd));
      } catch (e) {
        if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
        toast({ ok: false, message: UNREACHABLE });
      }
    });

  return (
    <li className={`plan-item py-3 ${done ? "plan-done" : ""} ${skipped ? "plan-skipped" : ""}`}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`${plan.title}: ${done ? "done, logged" : "not done yet"}`}
          disabled={readOnly || skipped}
          className={`tick tick-round ${done ? "tick-on" : ""}`}
          onClick={() =>
            done
              ? plan.transactionId && run(deleteTransaction, { id: plan.transactionId }, false)
              : run(completePlan, { id: plan.id }, true)
          }
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4">
            {done && <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
          </svg>
        </button>
        <span aria-hidden className="icon-tile tone-plain h-9 w-9">
          <svg viewBox="0 0 24 24" className="h-[1.125rem] w-[1.125rem]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={cat?.icon ?? ""} />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="plan-title truncate font-medium">{plan.title}</p>
          <p className="truncate text-sm text-muted">
            {skipped ? "Skipped · " : done ? "Logged · " : cat && cat.label !== plan.envelope ? `${cat.label} · ` : ""}
            from {plan.envelope}
          </p>
        </div>
        <span className="money whitespace-nowrap font-semibold">
          {plan.logged !== null && plan.logged !== plan.amount ? (
            <>
              <s className="mr-1 font-normal text-muted">{formatZAR(plan.amount)}</s>
              {formatZAR(plan.logged)}
            </>
          ) : (
            formatZAR(plan.amount)
          )}
        </span>
      </div>
      {!readOnly && !done && (
        <details className="plan-more ml-10 mt-1">
          <summary className="min-h-9 text-sm font-medium text-accent">{skipped ? "Options" : "Different amount or skip"}</summary>
          <div className="mt-2 space-y-3 pb-1">
            {!skipped && (
              <ActionForm action={completePlan} className="flex items-end gap-2">
                <input type="hidden" name="id" value={plan.id} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <label htmlFor={`plan-${plan.id}-amount`} className="label">Actually spent (R)</label>
                  <input id={`plan-${plan.id}-amount`} name="amount" inputMode="decimal" autoComplete="off" required className="input money" />
                </div>
                <SubmitButton className="btn btn-primary btn-sm" pending="Logging…">Log</SubmitButton>
              </ActionForm>
            )}
            <div className="flex flex-wrap gap-2">
              <ActionForm action={skipPlan}>
                <input type="hidden" name="id" value={plan.id} />
                <input type="hidden" name="skipped" value={skipped ? "false" : "true"} />
                <SubmitButton className="btn btn-secondary btn-sm">{skipped ? "Put back on the plan" : "Skip it"}</SubmitButton>
              </ActionForm>
              <ActionForm action={deletePlan}>
                <input type="hidden" name="id" value={plan.id} />
                <SubmitButton className="btn btn-quiet btn-sm">Remove</SubmitButton>
              </ActionForm>
            </div>
          </div>
        </details>
      )}
    </li>
  );
}
