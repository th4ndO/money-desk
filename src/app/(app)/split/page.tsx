import Link from "next/link";
import { Money } from "@/components/Money";
import { PageHeader } from "@/components/PageHeader";
import { requireUser } from "@/lib/auth";
import { todayJHB } from "@/lib/dates";
import { centsToInput, formatZAR, parseRandToCents } from "@/lib/money";
import { NEXT_CYCLE_WITHIN, type SplitMode, TARGET_MONTHS, TAX_RATE, splitMoney } from "@/lib/split";
import { getSplitContext } from "@/lib/split-data";
import { WhereToSave } from "@/components/WhereToSave";
import { getRecurring } from "@/lib/data";
import { hasDebt, splitSavings, whereToSave } from "@/lib/where-to-save";
import { ApplySplitForm } from "./forms";

export const metadata = { title: "Save & spend" };

const SOURCES = [
  { href: "https://www.bankrate.com/banking/what-is-the-50-30-20-rule/", label: "Bankrate: the 50/30/20 rule" },
  { href: "https://extension.psu.edu/budgeting-with-irregular-income", label: "Penn State Extension: budgeting with irregular income" },
  { href: "https://www.sanlamonline.co.za/knowledge-hub/how-to-build-a-realistic-emergency-fund-in-2026", label: "Sanlam: building a realistic emergency fund (2026)" },
  { href: "https://www.standardbank.co.za/southafrica/personal/learn/how-to-set-up-an-emergency-cash-fund", label: "Standard Bank: setting up an emergency cash fund" },
  { href: "https://www.sars.gov.za/guide-to-provisional-tax/", label: "SARS: guide to provisional tax" },
];

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export default async function SplitPage({ searchParams }: PageProps<"/split">) {
  const { supabase } = await requireUser();
  const today = todayJHB();
  const q = await searchParams;
  const raw = typeof q.amount === "string" ? q.amount : "";
  const mode: SplitMode = q.mode === "received" ? "received" : "have";
  const setAsideTax = q.tax === "on";
  const amount = raw ? parseRandToCents(raw) : null;
  const badAmount = raw !== "" && (amount === null || amount <= 0);

  const [ctx, recurring] = await Promise.all([getSplitContext(supabase, today), getRecurring(supabase)]);
  const r = amount && amount > 0 ? splitMoney({ ...ctx.plan, amount, mode, setAsideTax }) : null;
  const p = ctx.plan;
  const months = r ? r.fundMonths.toFixed(1).replace(/\.0$/, "") : "";
  const next = r && r.nextNeeds > 0 ? ctx.next : null;
  const spendDays = p.daysLeft + (next ? p.nextDays : 0);
  const spots = r ? whereToSave({ fundMonths: r.fundMonths, debt: hasDebt(recurring) }) : [];
  const savingsSplit = r ? splitSavings(r.save, spots, { fund: p.emergencyFund, monthly: p.monthlyEssentials }) : {};
  const emergencyPot = ctx.reserves.find((x) => x.spendable)?.name;

  return (
    <div className="space-y-6">
      <PageHeader title="Save & spend" />

      <form method="get" className="card space-y-4" aria-label="Amount to split">
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="label mb-1.5">This money is…</legend>
          <label className="choice">
            <input type="radio" name="mode" value="have" defaultChecked={mode === "have"} /> In my account now
          </label>
          <label className="choice">
            <input type="radio" name="mode" value="received" defaultChecked={mode === "received"} /> Just received
          </label>
        </fieldset>
        <div className="space-y-1.5">
          <label htmlFor="amount" className="label">Amount (R)</label>
          <input id="amount" name="amount" inputMode="decimal" defaultValue={amount ? centsToInput(amount) : raw} required className="input money text-lg" placeholder="4 700" />
          {badAmount && <p className="text-sm text-bad">Enter an amount like 4700 or 4 700.50.</p>}
          <p className="text-xs text-muted">Use your everyday account only.</p>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="tax" defaultChecked={setAsideTax} className="mt-1" />
          <span>Set aside {TAX_RATE * 100}% for tax first <span className="text-muted">(freelance income)</span></span>
        </label>
        <button type="submit" className="btn btn-primary w-full">Work it out</button>
      </form>

      {!ctx.cycle && (
        <p className="notice text-sm">No cycle in use, so bills aren&apos;t counted.</p>
      )}

      {r && amount && (
        <section className="space-y-4" aria-labelledby="split-title">
          <h2 id="split-title" className="section-title">
            Splitting <Money cents={amount} />
          </h2>

          {r.shortfall > 0 && (
            <p className="notice notice-bad text-sm">
              <Money cents={r.shortfall} /> short of your plan. Nothing to save or spend yet.
            </p>
          )}

          <div className="flex h-4 overflow-hidden rounded-full border border-border" role="img"
            aria-label={`Tax ${pct(r.tax, amount)}%, needs ${pct(r.needs, amount)}%, save ${pct(r.save, amount)}%, personal ${pct(r.personal, amount)}%`}>
            {r.tax > 0 && <span className="bg-warn" style={{ width: `${(r.tax / amount) * 100}%` }} />}
            {r.needs > 0 && <span className="bg-muted" style={{ width: `${(r.needs / amount) * 100}%` }} />}
            {r.save > 0 && <span className="bg-good" style={{ width: `${(r.save / amount) * 100}%` }} />}
            {r.personal > 0 && <span className="bg-accent" style={{ width: `${(r.personal / amount) * 100}%` }} />}
          </div>

          <ul className="space-y-3">
            {r.tax > 0 && (
              <SplitRow swatch="bg-warn" label="Set aside for tax" cents={r.tax} share={pct(r.tax, amount)}>
                {TAX_RATE * 100}%, the lowest bracket.
              </SplitRow>
            )}
            <SplitRow swatch="bg-muted" label="Keep for bills and needs" cents={r.needs} share={pct(r.needs, amount)} testId="split-needs">
              {mode === "have" ? (
                <>Bills <Money cents={p.billsDue} /> + envelopes <Money cents={p.essentialsLeft} /></>
              ) : p.planGap > 0 ? (
                <>Plan is <Money cents={p.planGap} /> short</>
              ) : (
                <>Plan already fully funded</>
              )}
              {next && (
                <> + {next.name} <Money cents={r.nextNeeds} /></>
              )}
            </SplitRow>
            <SplitRow swatch="bg-good" label="Save" cents={r.save} share={pct(r.save, amount)} testId="split-save">
              {r.stage === "short" ? (
                <>Needs come first</>
              ) : r.stage === "starter" ? (
                <>Savings cover less than one month. Half goes here.</>
              ) : r.stage === "building" ? (
                <>Savings cover {months} months. Aim for {TARGET_MONTHS}.</>
              ) : (
                <>Savings cover {months} months. Goal reached.</>
              )}
            </SplitRow>
            <SplitRow swatch="bg-accent" label="Yours to spend" cents={r.personal} share={pct(r.personal, amount)} testId="split-personal">
              {r.personal > 0 ? (
                <>
                  <Money cents={r.personalPerDay} /> a day for {spendDays} {spendDays === 1 ? "day" : "days"}
                  {next ? <>, to the end of {next.name}.</> : "."}
                  {mode === "have" && ctx.personalLeft > r.personal && (
                    <> Your envelopes hold <Money cents={ctx.personalLeft} />; spend only this.</>
                  )}
                </>
              ) : (
                <>Nothing spare yet</>
              )}
            </SplitRow>
          </ul>

          {mode === "received" && ctx.cycle ? (
            <section className="card space-y-3" aria-labelledby="apply-title">
              <h3 id="apply-title" className="font-semibold">Record it this way</h3>
              <ApplySplitForm
                amount={amount}
                tax={setAsideTax}
                reserves={ctx.reserves.map(({ id, name }) => ({ id, name }))}
                personalEnvelope={ctx.personalEnvelope?.name ?? null}
                save={r.save}
              />
            </section>
          ) : mode === "have" && r.save > 0 ? (
            <p className="notice text-sm">
              Today, move {formatZAR(r.save)} to your savings account and add it on{" "}
              <Link href="/reserves" className="link">Reserves</Link>.
            </p>
          ) : null}
        </section>
      )}

      {r && r.save > 0 && (
        <WhereToSave spots={spots} months={r.fundMonths} amounts={savingsSplit} taxAmount={r.tax} emergencyPot={emergencyPot} />
      )}

      <details className="card text-sm">
        <summary className="font-medium">How it works</summary>
        <ol className="mt-2 list-decimal space-y-2 pl-5">
          <li><strong>Needs first.</strong> Bills and everyday envelopes are kept aside. In the last {NEXT_CYCLE_WITHIN} days of a cycle, the next one&apos;s too.</li>
          <li><strong>Then save.</strong> 40% of what&apos;s left (50/30/20 rule).</li>
          <li><strong>Emergency fund.</strong> Half is saved until you have one month of essentials. Aim for 6.</li>
          <li><strong>Tax.</strong> {TAX_RATE * 100}% covers the lowest bracket. Check with SARS.</li>
        </ol>
        <details>
          <summary className="link cursor-pointer">Sources</summary>
          <ul className="link-list mt-2">
            {SOURCES.map((s) => (
              <li key={s.href}><a href={s.href} className="link" target="_blank" rel="noreferrer">{s.label}</a></li>
            ))}
          </ul>
        </details>
      </details>
    </div>
  );
}

function SplitRow({
  swatch,
  label,
  cents,
  share,
  testId,
  children,
}: {
  swatch: string;
  label: string;
  cents: number;
  share: number;
  testId?: string;
  children: React.ReactNode;
}) {
  return (
    <li className="card" data-testid={testId}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="flex items-center gap-2 font-medium">
          <span className={`inline-block h-3 w-3 rounded-full ${swatch}`} aria-hidden />
          {label}
        </p>
        <p className="text-right">
          <Money cents={cents} className="text-xl font-semibold" />
          <span className="ml-2 text-sm text-muted">{share}%</span>
        </p>
      </div>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </li>
  );
}
