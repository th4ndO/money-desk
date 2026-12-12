"use client";

import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { centsToInput, formatZAR } from "@/lib/money";
import { applySplit } from "./actions";

export function ApplySplitForm({
  amount,
  tax,
  reserves,
  personalEnvelope,
  save,
}: {
  amount: number;
  tax: boolean;
  reserves: { id: string; name: string }[];
  personalEnvelope: string | null;
  save: number;
}) {
  const preferred = reserves.find((r) => /sav/i.test(r.name)) ?? reserves[0];
  return (
    <ActionForm action={applySplit} className="space-y-3">
      <input type="hidden" name="amount" value={centsToInput(amount)} />
      {tax && <input type="hidden" name="tax" value="on" />}
      <div className="space-y-1.5">
        <label htmlFor="split-source" className="label">Where did it come from?</label>
        <input id="split-source" name="source" required maxLength={200} placeholder="Client invoice PP-INV-0005" className="input" />
      </div>
      {save > 0 && (
        <div className="space-y-1.5">
          <label htmlFor="split-reserve" className="label">Put the {formatZAR(save)} savings in</label>
          <select id="split-reserve" name="reserve" defaultValue={preferred?.id ?? ""} className="input">
            {reserves.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
            <option value="">Leave it in Ready to allocate</option>
          </select>
        </div>
      )}
      <p className="text-sm text-muted">
        This records the income, funds this cycle&apos;s plan
        {personalEnvelope ? `, and puts your personal money in ${personalEnvelope}` : ""}. Anything without a home waits
        in Ready to allocate. You can undo it on History.
      </p>
      <SubmitButton className="btn btn-primary w-full" pending="Saving…">Record and split it</SubmitButton>
    </ActionForm>
  );
}
