import Link from "next/link";
import { notFound } from "next/navigation";
import { BillRow } from "@/components/BillRow";
import { EnvelopeBars } from "@/components/EnvelopeBars";
import { LogSpendForm } from "@/components/LogSpendForm";
import { Money } from "@/components/Money";
import { Pill } from "@/components/Pill";
import { ReviewTable } from "@/components/ReviewTable";
import { requireUser } from "@/lib/auth";
import { getCycleBundle } from "@/lib/data";
import { getCycleExtras } from "@/lib/envelope-history";
import { formatDate, formatShortDate, todayJHB } from "@/lib/dates";
import { reviewCycle } from "@/lib/review";
import { cycleStatus, healthTone, summariseCycle } from "@/lib/summary";
import { AddOneOffForm, CycleLifecycle, ItemEditor, PocketEditor, TransactionEditor } from "./editors";

const STATUS_LABEL = { planned: "Planned", active: "Current", ended: "Ended", closed: "Closed" } as const;

export default async function CycleDetail({ params }: PageProps<"/cycles/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireUser();
  const [bundle, extras] = await Promise.all([getCycleBundle(supabase, id), getCycleExtras(supabase, id)]);
  if (!bundle) notFound();

  const { cycle, items, transactions } = bundle;
  const today = todayJHB();
  const status = cycleStatus(cycle, today);
  const closed = status === "closed";
  const s = summariseCycle(cycle, items, transactions, today);
  const bills = items.filter((i) => i.kind !== "envelope");
  const envelopeItems = items.filter((i) => i.kind === "envelope");
  const envelopeOptions = envelopeItems.map((e) => ({ id: e.id, name: e.name, category: e.category }));
  const envelopeName = new Map(envelopeItems.map((e) => [e.id, e.name]));
  const defaultDate = today < cycle.start_date ? cycle.start_date : today > cycle.end_date ? cycle.end_date : today;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/cycles" className="tap text-sm text-muted hover:text-text">← All cycles</Link>
        <header className="mt-1">
          <h1 className="text-3xl leading-tight">{cycle.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>{formatDate(cycle.start_date)} – {formatDate(cycle.end_date)}</span>
            <Pill tone={status === "active" ? "accent" : "neutral"}>{STATUS_LABEL[status]}</Pill>
            {!closed && <Pill tone={healthTone(s.health)}>{s.health}</Pill>}
          </p>
        </header>
        {closed && <p className="notice mt-4 text-sm">Closed. Reopen it at the bottom to make changes.</p>}
      </div>

      <section className="hero" aria-labelledby="cycle-left">
        <p id="cycle-left" className="relative z-10 text-sm font-medium text-white/85">Left</p>
        <p className="hero-amount relative z-10 mt-2"><Money cents={s.left} signed /></p>
        <div className="bar relative z-10 mt-4" aria-hidden>
          <span style={{ width: `${s.pocket > 0 ? Math.min(100, Math.max(0, Math.round((s.spent / s.pocket) * 100))) : 0}%` }} />
        </div>
        <dl className="hero-stats relative z-10">
          <div>
            <dt>Pocket</dt>
            <dd><Money cents={s.pocket} /></dd>
          </div>
          <div>
            <dt>Planned</dt>
            <dd><Money cents={s.planned} /></dd>
          </div>
          <div>
            <dt>Spent</dt>
            <dd><Money cents={s.spent} /></dd>
          </div>
        </dl>
      </section>

      {!closed && s.planned > s.pocket && (
        <p className="notice text-sm">
          <Money cents={s.planned - s.pocket} /> of the plan isn&apos;t funded.{" "}
          <Link href={`/allocate?cycle=${cycle.id}`} className="link">Fund it</Link>
        </p>
      )}
      {!closed && (
        <div className="space-y-3">
          <Link href={`/allocate?cycle=${cycle.id}`} className="btn btn-primary w-full">
            Add money to {cycle.name}
          </Link>
          <details className="card">
            <summary className="font-medium">Pocket and notes</summary>
            <div className="mt-3">
              <PocketEditor cycleId={cycle.id} pocket={cycle.pocket_cents} notes={cycle.notes} />
            </div>
          </details>
        </div>
      )}
      {closed && cycle.notes && <p className="text-muted">Notes: {cycle.notes}</p>}

      <section aria-labelledby="bills-title">
        <div className="section-head">
          <h2 id="bills-title" className="section-title">Bills and savings</h2>
          <span className="text-sm text-muted">{s.billsPaidCount}/{s.billsCount} paid · <Money cents={s.billsDue} /> due</span>
        </div>
        {bills.length === 0 ? (
          <p className="list-card py-4 text-muted">No bills in this cycle.</p>
        ) : (
          <ul className="list-card">
            {bills.map((b) => (
              <BillRow key={b.id} item={b} today={today} readOnly={closed}>
                {!closed && (
                  <details className="-mt-2 pb-2 pl-10">
                    <summary className="min-h-9 text-sm font-medium text-accent" aria-label={`Edit ${b.name}`}>Edit</summary>
                    <div className="pt-2">
                      <ItemEditor item={b} minDate={cycle.start_date} maxDate={cycle.end_date} />
                    </div>
                  </details>
                )}
              </BillRow>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="env-title">
        <div className="section-head">
          <h2 id="env-title" className="section-title">Envelopes</h2>
        </div>
        <EnvelopeBars envelopes={s.envelopes} cycleId={cycle.id} readOnly={closed} histories={extras.histories} loans={extras.loanOptions} />
        {!closed && envelopeItems.length > 0 && (
          <details className="mt-3">
            <summary className="text-sm text-muted hover:text-text">Edit envelope amounts</summary>
            <div className="mt-3 space-y-4">
              {envelopeItems.map((e) => (
                <div key={e.id} className="card">
                  <ItemEditor item={e} minDate={cycle.start_date} maxDate={cycle.end_date} />
                </div>
              ))}
            </div>
          </details>
        )}
      </section>

      <section aria-labelledby="spend-title" className="space-y-4">
        <h2 id="spend-title" className="section-title">Spending</h2>
        {!closed && (
          <div className="card">
            <LogSpendForm
              cycleId={cycle.id}
              envelopes={envelopeOptions}
              showDate
              minDate={cycle.start_date}
              maxDate={cycle.end_date}
              defaultDate={defaultDate}
              idPrefix="detail-log"
              loans={extras.loanOptions}
            />
          </div>
        )}
        {transactions.length === 0 ? (
          <p className="text-muted">Nothing logged yet.</p>
        ) : (
          <ul className="list-card">
            {transactions.map((t) => (
              <li key={t.id} className="block py-3">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {t.kind === "lend"
                        ? `Lent to ${t.counterparty}`
                        : t.kind === "refund"
                          ? t.repays_id ? `${t.counterparty ?? "Loan"} paid back` : `Money back${t.counterparty ? ` from ${t.counterparty}` : ""}`
                          : t.note || (t.cycle_item_id ? envelopeName.get(t.cycle_item_id) : "Unplanned")}
                    </p>
                    <p className="text-sm text-muted">
                      {formatShortDate(t.date)} · {t.kind === "refund" ? "into " : ""}
                      {t.cycle_item_id ? envelopeName.get(t.cycle_item_id) : "Unplanned"}
                      {t.kind !== "spend" && t.kind && t.note ? ` · ${t.note}` : ""}
                    </p>
                  </div>
                  <span className={`money ${t.kind === "refund" ? "text-good" : t.kind === "lend" ? "text-warn" : ""}`}>
                    {t.kind === "refund" ? "+" : ""}
                    <Money cents={t.amount_cents} />
                  </span>
                </div>
                {!closed && (
                  <details className="mt-1">
                    <summary className="min-h-9 text-sm font-medium text-accent">Edit</summary>
                    <div className="mt-2">
                      <TransactionEditor tx={t} envelopes={envelopeOptions} minDate={cycle.start_date} maxDate={cycle.end_date} />
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {!closed && (
        <section aria-labelledby="oneoff-title">
          <details className="card">
            <summary id="oneoff-title" className="font-medium">Add a one-off item to this cycle</summary>
            <div className="mt-4">
              <AddOneOffForm cycleId={cycle.id} minDate={cycle.start_date} maxDate={cycle.end_date} />
            </div>
          </details>
        </section>
      )}

      {(status === "ended" || status === "closed") && (
        <section aria-labelledby="review-title">
          <h2 id="review-title" className="section-title mb-2">Review: planned vs actual</h2>
          <ReviewTable review={reviewCycle(cycle.pocket_cents, items, transactions)} />
        </section>
      )}

      <section aria-label="Close or delete">
        <CycleLifecycle cycleId={cycle.id} closed={closed} name={cycle.name} />
      </section>
    </div>
  );
}
