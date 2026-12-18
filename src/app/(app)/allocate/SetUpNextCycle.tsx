"use client";

import { ActionForm } from "@/components/ActionForm";
import { Money } from "@/components/Money";
import { SubmitButton } from "@/components/SubmitButton";
import { formatShortDate } from "@/lib/dates";
import { setUpNextCycle } from "./actions";

/** The next cycle hasn't been made yet: make it from Recurring so money can go in now. */
export function SetUpNextCycle({ name, start, end, planned, ready }: { name: string; start: string; end: string; planned: number; ready: number }) {
  const month = name.split(" ")[0];
  return (
    <section className="card space-y-4 pop-in" aria-labelledby="next-setup">
      <div>
        <h2 id="next-setup" className="text-xl font-semibold">Get {month} ready</h2>
        <p className="mt-1 text-sm text-muted">
          {formatShortDate(start)} – {formatShortDate(end)}. Your Recurring list plans <Money cents={planned} /> for it.
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-surface-2 p-3">
          <dt className="text-muted">{month} needs</dt>
          <dd className="money mt-0.5 text-lg font-semibold"><Money cents={planned} /></dd>
        </div>
        <div className="rounded-xl bg-surface-2 p-3">
          <dt className="text-muted">Ready to allocate</dt>
          <dd className="money mt-0.5 text-lg font-semibold"><Money cents={ready} signed /></dd>
        </div>
      </dl>
      <ActionForm action={setUpNextCycle}>
        <input type="hidden" name="start_date" value={start} />
        <SubmitButton className="btn btn-primary w-full" pending="Setting up…">Set up {month}</SubmitButton>
      </ActionForm>
      <p className="text-xs text-muted">Nothing moves yet. You choose how much goes in next.</p>
    </section>
  );
}
