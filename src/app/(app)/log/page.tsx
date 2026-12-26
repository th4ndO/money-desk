import Link from "next/link";
import { LogSpendForm } from "@/components/LogSpendForm";
import { Money } from "@/components/Money";
import { requireUser } from "@/lib/auth";
import { ensureCurrentCycle } from "@/lib/cycle-start";
import { getCycleBundle, getNextOpenCycle } from "@/lib/data";
import { formatShortDate, todayJHB } from "@/lib/dates";
import { getCycleExtras } from "@/lib/envelope-history";
import { summariseCycle } from "@/lib/summary";

export const metadata = { title: "Log spending" };

const KIND_WORD = { spend: "", lend: "Lent · ", refund: "Back · " } as const;

/** The middle button on the bar: log spending in as few taps as possible. */
export default async function LogPage() {
  const { supabase } = await requireUser();
  const today = todayJHB();
  const covering = await ensureCurrentCycle(supabase, today);
  const cycle = !covering ? await getNextOpenCycle(supabase, today) : covering.closed_at ? await getNextOpenCycle(supabase, covering.end_date) : covering;
  const [bundle, extras] = cycle ? await Promise.all([getCycleBundle(supabase, cycle.id), getCycleExtras(supabase, cycle.id)]) : [null, null];

  if (!cycle || !bundle || !extras) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl leading-tight">Log spending</h1>
        <p className="notice">There&apos;s no cycle to log into yet. <Link href="/" className="link">Set one up on Today</Link>.</p>
      </div>
    );
  }

  const s = summariseCycle(bundle.cycle, bundle.items, bundle.transactions, today);
  const itemCategory = new Map(bundle.items.map((i) => [i.id, i.category]));
  const envelopes = s.envelopes.map((e) => ({ id: e.id, name: e.name, category: itemCategory.get(e.id) ?? null }));
  const uses = new Map<string, number>();
  for (const t of bundle.transactions) if (t.cycle_item_id) uses.set(t.cycle_item_id, (uses.get(t.cycle_item_id) ?? 0) + 1);
  const quick = [...envelopes].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0)).slice(0, 4);
  const names = new Map(bundle.items.map((i) => [i.id, i.name]));
  const recent = bundle.transactions.slice(0, 5);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl leading-tight">Log spending</h1>
        <p className="mt-1 text-muted">
          {cycle.name} · <Money cents={s.left} signed /> left in pocket
        </p>
      </header>

      <section id="log" className="card" aria-label="New entry" data-tour="log-form">
        <LogSpendForm cycleId={cycle.id} envelopes={envelopes} quick={quick} loans={extras.loanOptions} autoFocus />
      </section>

      {s.envelopes.length > 0 && (
        <section aria-labelledby="left-title">
          <h2 id="left-title" className="section-title mb-1">Left in envelopes</h2>
          <ul>
            {s.envelopes.map((e) => (
              <li key={e.id} className="row justify-between text-sm">
                <span>{e.name}</span>
                <Money cents={e.remaining} signed className="font-medium" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="recent-title">
        <div className="mb-1 flex items-center justify-between">
          <h2 id="recent-title" className="section-title">Logged lately</h2>
          <Link href="/history" className="link tap text-sm">All history</Link>
        </div>
        {recent.length === 0 ? (
          <p className="py-2 text-sm text-muted">Nothing logged in {cycle.name} yet.</p>
        ) : (
          <ul>
            {recent.map((t) => (
              <li key={t.id} className="row justify-between text-sm">
                <span className="min-w-0">
                  <span className="block truncate">{t.note || (t.cycle_item_id ? names.get(t.cycle_item_id) : "Unplanned")}</span>
                  <span className="block text-muted">
                    {KIND_WORD[t.kind ?? "spend"]}
                    {t.cycle_item_id ? names.get(t.cycle_item_id) : "Unplanned"} · {formatShortDate(t.date)}
                  </span>
                </span>
                <Money cents={t.kind === "refund" ? -t.amount_cents : t.amount_cents} className="flex-none" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
