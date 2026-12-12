import { addStarterItems } from "@/app/(app)/recurring/actions";
import { STARTER_ROWS } from "@/lib/starter";
import { ActionForm } from "./ActionForm";
import { SubmitButton } from "./SubmitButton";

const KIND_LABEL = { bill: "Bill", envelope: "Envelope", saving: "Saving" } as const;

/** Common bills and envelopes with amount boxes; blank rows are skipped. */
export function StarterForm() {
  return (
    <ActionForm action={addStarterItems} className="space-y-3">
      <ul className="space-y-2">
        {STARTER_ROWS.map((r, i) => (
          <li key={r.name} className="grid grid-cols-[1fr_6.5rem] gap-2">
            <div className="space-y-1">
              <label htmlFor={`st-name-${i}`} className="sr-only">Name</label>
              <input id={`st-name-${i}`} name={`name_${i}`} defaultValue={r.name} maxLength={100} className="input" />
              <p className="text-xs text-muted">
                {KIND_LABEL[r.kind]}
                {r.kind !== "envelope" && (
                  <>
                    {" "}· due on day{" "}
                    <input
                      name={`due_${i}`}
                      aria-label={`${r.name} due day`}
                      type="number"
                      min={1}
                      max={31}
                      defaultValue={r.dueDay ?? 1}
                      className="ml-1 inline-block h-7 w-12 rounded border border-border bg-surface px-1 text-center text-xs text-text"
                    />
                  </>
                )}
              </p>
            </div>
            <div>
              <label htmlFor={`st-amount-${i}`} className="sr-only">{r.name} amount in rand</label>
              <input id={`st-amount-${i}`} name={`amount_${i}`} inputMode="decimal" autoComplete="off" placeholder="R" className="input money" />
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Leave a row blank to skip it. You can rename, change or add more later on Recurring.</p>
      <SubmitButton className="btn btn-primary w-full" pending="Adding…">Add these and start</SubmitButton>
    </ActionForm>
  );
}
