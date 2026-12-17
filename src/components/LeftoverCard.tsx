"use client";

import { carryOverLeftover } from "@/app/(app)/cycles/actions";
import { ActionForm } from "./ActionForm";
import { Money } from "./Money";
import { SubmitButton } from "./SubmitButton";

/** What was left in the previous cycle's pocket, and a one-time carry-over. */
export function LeftoverCard({
  cycleId,
  name,
  left,
  carried,
}: {
  cycleId: string;
  name: string;
  left: number;
  carried: boolean;
}) {
  const month = name.split(" ")[0];
  return (
    <section className="card flex flex-wrap items-center justify-between gap-3" aria-labelledby="leftover-title">
      <div>
        <h2 id="leftover-title" className="text-sm text-muted">
          {left >= 0 ? `Left over from ${month}` : `${month} went over`}
        </h2>
        <Money cents={Math.abs(left)} className={`display text-2xl font-bold ${left < 0 ? "text-bad" : ""}`} />
        {left > 0 && carried && <p className="text-sm text-muted">Already added to Ready to allocate.</p>}
      </div>
      {left > 0 && !carried && (
        <ActionForm action={carryOverLeftover}>
          <input type="hidden" name="cycle_id" value={cycleId} />
          <SubmitButton className="btn btn-primary btn-sm" pending="Moving…">Add to Ready to allocate</SubmitButton>
        </ActionForm>
      )}
    </section>
  );
}
