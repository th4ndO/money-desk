"use client";

import { useRef, useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { CategorySelect } from "@/components/CategorySelect";
import { SubmitButton } from "@/components/SubmitButton";
import { categoryByKey } from "@/lib/categories";
import { type EnvelopeChoice, pickEnvelope, planCategory } from "@/lib/day-plan";
import { centsToInput, formatZAR } from "@/lib/money";
import { addPlan } from "./actions";

export interface QuickPlan {
  title: string;
  amount: number;
  envelopeId: string | null;
}

/**
 * What, how much, done. The envelope follows the category (Uber → Transport)
 * until you pick one yourself, so the plan comes out of the right place
 * without thinking about it.
 */
export function PlanForm({
  cycleId,
  date,
  envelopes,
  quick,
}: {
  cycleId: string;
  date: string;
  envelopes: EnvelopeChoice[];
  quick: QuickPlan[];
}) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [envelopeId, setEnvelopeId] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const autoCategory = category || planCategory(title);
  const autoEnvelope = pickEnvelope(autoCategory, envelopes);
  const envelope = envelopeId === null ? autoEnvelope?.id ?? "" : envelopeId;
  const chosen = envelopes.find((e) => e.id === envelope);

  const reset = () => {
    setTitle("");
    setAmount("");
    setCategory("");
    setEnvelopeId(null);
  };

  return (
    <ActionForm action={addPlan} onSuccess={reset} className="grid grid-cols-2 gap-3">
      <input type="hidden" name="cycle_id" value={cycleId} />
      <input type="hidden" name="date" value={date} />
      {quick.length > 0 && (
        <div className="col-span-2 -mt-1" role="group" aria-label="Things you often spend on">
          <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">Usual</p>
          <div className="chips">
            {quick.map((q) => {
              const cat = categoryByKey(planCategory(q.title));
              return (
                <button
                  key={q.title}
                  type="button"
                  className="chip"
                  onClick={() => {
                    setTitle(q.title);
                    setAmount(centsToInput(q.amount));
                    setCategory("");
                    setEnvelopeId(q.envelopeId && envelopes.some((e) => e.id === q.envelopeId) ? q.envelopeId : null);
                    amountRef.current?.focus();
                  }}
                >
                  {cat && (
                    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={cat.icon} />
                    </svg>
                  )}
                  {q.title}
                  <span className="chip-note">{formatZAR(q.amount)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="space-y-1.5">
        <label htmlFor="plan-title" className="label">What for</label>
        <input
          id="plan-title"
          name="title"
          required
          maxLength={100}
          autoComplete="off"
          placeholder="Lunch"
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="plan-amount" className="label">Amount (R)</label>
        <input
          ref={amountRef}
          id="plan-amount"
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          required
          placeholder="80"
          className="input money"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="plan-envelope" className="label">From</label>
        <select
          id="plan-envelope"
          name="cycle_item_id"
          className="input select"
          value={envelope}
          onChange={(e) => setEnvelopeId(e.target.value)}
        >
          {envelopes.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
          <option value="">Unplanned</option>
        </select>
      </div>
      <CategorySelect
        id="plan-category"
        value={category}
        onChange={setCategory}
        note={title}
        envelope={chosen ? { name: chosen.name, category: chosen.category } : null}
      />
      <SubmitButton className="btn btn-primary col-span-2" pending="Adding…">Add to plan</SubmitButton>
    </ActionForm>
  );
}
