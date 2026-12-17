import { Money } from "@/components/Money";
import { PageHeader } from "@/components/PageHeader";
import { Pill } from "@/components/Pill";
import { requireUser } from "@/lib/auth";
import type { ReserveRow } from "@/lib/types";
import { WhereToSave } from "@/components/WhereToSave";
import { getRecurring } from "@/lib/data";
import { todayJHB } from "@/lib/dates";
import { emergencyPots, hasDebt, monthlyEssentials, savingsPots, tfsaPot, whereToSave } from "@/lib/where-to-save";
import { DeleteReserve, ReserveForm } from "./forms";

export const metadata = { title: "Reserves" };

export default async function ReservesPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("reserves")
    .select("id, name, balance_cents, spendable, notes, sort_order")
    .order("sort_order")
    .order("created_at");
  const reserves = (data ?? []) as ReserveRow[];
  const recurring = await getRecurring(supabase);
  const essentials = monthlyEssentials(recurring, todayJHB());
  const total = reserves.reduce((s, r) => s + r.balance_cents, 0);
  const fundPots = emergencyPots(reserves);
  const longPots = savingsPots(reserves);
  const fund = fundPots.reduce((s, r) => s + r.balance_cents, 0);
  const saved = total - fund;
  // Months the emergency fund alone would cover; investments don't count.
  const months = essentials > 0 ? fund / essentials : null;
  const spots = whereToSave({ fundMonths: months ?? 0, debt: hasDebt(recurring) });

  return (
    <div className="space-y-8">
      <PageHeader title="Reserves" />
      <section className="hero" aria-labelledby="total-title">
        <p id="total-title" className="relative z-10 text-sm font-medium text-white/85">Total saved</p>
        <p className="hero-amount relative z-10 mt-2"><Money cents={total} /></p>
        <dl className="hero-stats relative z-10">
          <div>
            <dt>Emergency</dt>
            <dd><Money cents={fund} /></dd>
          </div>
          <div>
            <dt>Savings</dt>
            <dd><Money cents={saved} /></dd>
          </div>
          <div>
            <dt>Covers</dt>
            <dd className="money">{months === null ? "–" : `${months < 10 ? months.toFixed(1).replace(/\.0$/, "") : Math.round(months)} mo`}</dd>
          </div>
        </dl>
      </section>
      <section>
        {reserves.length === 0 ? (
          <p className="text-muted">No pots yet.</p>
        ) : (
          <ul className="list-card">
            {reserves.map((r) => (
              <li key={r.id} className="block py-3">
                <details>
                  <summary className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{r.name}</p>
                      {r.notes && <p className="truncate text-sm text-muted">{r.notes}</p>}
                    </div>
                    {r.spendable && <Pill tone="accent">Emergency</Pill>}
                    <Money cents={r.balance_cents} className="font-semibold" />
                  </summary>
                  <div className="mt-3 space-y-2">
                    <ReserveForm reserve={r} />
                    <DeleteReserve id={r.id} name={r.name} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
      <WhereToSave spots={spots} months={months} pots={{ emergency: fundPots[0]?.name, tfsa: tfsaPot(longPots)?.name }} />
      <section className="card" aria-labelledby="add-reserve">
        <h2 id="add-reserve" className="mb-4 font-semibold">Add a pot</h2>
        <ReserveForm />
      </section>
    </div>
  );
}
