import { Money } from "@/components/Money";
import type { Cents } from "@/lib/money";
import { SA, type Spot, type SpotKey } from "@/lib/where-to-save";

const ICON: Record<Spot["key"], { d: string; tone: string }> = {
  emergency: { d: "M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z", tone: "tone-info" },
  debt: { d: "M4 7h16v10H4zM4 11h16M8 15h3", tone: "tone-warn" },
  tfsa: { d: "M4 18l5-6 4 3 7-9M15 6h5v5", tone: "tone-good" },
  ra: { d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2", tone: "tone-good" },
  tax: { d: "M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21zM10 8h4M10 12h4", tone: "tone-plain" },
};

/**
 * Ranked places to put savings, with a one-line reason each. With `amounts`,
 * each place also says how much of this money goes there.
 */
export function WhereToSave({
  spots,
  months,
  amounts,
  taxAmount = 0,
  pots = {},
}: {
  spots: Spot[];
  months: number | null;
  amounts?: Partial<Record<SpotKey, Cents>>;
  /** Tax set aside from this money, shown against "Tax money". */
  taxAmount?: Cents;
  /** Your own pots to name instead of the generic advice. */
  pots?: { emergency?: string; tfsa?: string };
}) {
  const amountFor = (k: SpotKey): Cents | null => (k === "tax" ? (taxAmount > 0 ? taxAmount : null) : amounts ? (amounts[k] ?? 0) : null);
  return (
    <section aria-labelledby="where-title">
      <div className="section-head">
        <h2 id="where-title" className="section-title">Where to put savings</h2>
        {months !== null && (
          <span className="pill pill-accent">{months < 10 ? months.toFixed(1).replace(/\.0$/, "") : Math.round(months)} months covered</span>
        )}
      </div>
      <ol className="list-card">
        {spots.map((s, i) => (
          <li key={s.key} className="row items-start py-3.5">
            <span aria-hidden className={`icon-tile ${ICON[s.key].tone}`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d={ICON[s.key].d} />
              </svg>
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold">{i + 1}. {s.title}</span>
                  <span className="pill pill-neutral text-xs">{s.tag}</span>
                </p>
                {amountFor(s.key) !== null && (
                  amountFor(s.key)! > 0 ? (
                    <Money cents={amountFor(s.key)!} className="shrink-0 text-lg font-semibold" />
                  ) : (
                    <span className="shrink-0 text-sm text-muted">Later</span>
                  )
                )}
              </div>
              <p className="mt-0.5 text-sm font-medium">{s.key === "emergency" && pots.emergency ? `Your ${pots.emergency}` : s.key === "tfsa" && pots.tfsa ? `Your ${pots.tfsa}` : s.where}</p>
              <p className="text-sm text-muted">{s.why}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-2 px-1 text-xs text-muted">
        General guidance for the {SA.taxYear} tax year, not personal advice. Compare fees before you sign up.
      </p>
    </section>
  );
}
