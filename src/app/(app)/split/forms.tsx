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
  emergency,
  longTerm,
  fundPot,
  longPot,
}: {
  amount: number;
  tax: boolean;
  reserves: { id: string; name: string }[];
  personalEnvelope: string | null;
  emergency: number;
  longTerm: number;
  fundPot: string | null;
  longPot: string | null;
}) {
  return (
    <ActionForm action={applySplit} className="space-y-3">
      <input type="hidden" name="amount" value={centsToInput(amount)} />
      {tax && <input type="hidden" name="tax" value="on" />}
      <div className="space-y-1.5">
        <label htmlFor="split-source" className="label">Where did it come from?</label>
        <input id="split-source" name="source" required maxLength={200} placeholder="Client invoice PP-INV-0005" className="input" />
      </div>
      {emergency > 0 && (
        <PotPicker id="split-reserve" name="reserve" label={`Put the ${formatZAR(emergency)} emergency fund in`} reserves={reserves} preferred={fundPot} />
      )}
      {longTerm > 0 && (
        <PotPicker id="split-savings-reserve" name="savings_reserve" label={`Put the ${formatZAR(longTerm)} savings in`} reserves={reserves} preferred={longPot ?? fundPot} />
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

function PotPicker({ id, name, label, reserves, preferred }: { id: string; name: string; label: string; reserves: { id: string; name: string }[]; preferred: string | null }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} name={name} defaultValue={preferred ?? ""} className="input">
        {reserves.map((r) => (
          <option key={r.id} value={r.id}>{r.name}</option>
        ))}
        <option value="">Leave it in Ready to allocate</option>
      </select>
    </div>
  );
}
