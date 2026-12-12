import Link from "next/link";
import { Money } from "@/components/Money";
import { PageHeader } from "@/components/PageHeader";
import { requireUser } from "@/lib/auth";
import { todayJHB } from "@/lib/dates";
import { centsToInput, formatZAR, parseRandToCents } from "@/lib/money";
import { type SplitMode, TARGET_MONTHS, TAX_RATE, splitMoney } from "@/lib/split";
import { getSplitContext } from "@/lib/split-data";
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

  const ctx = await getSplitContext(supabase, today);
  const r = amount && amount > 0 ? splitMoney({ ...ctx.plan, amount, mode, setAsideTax }) : null;
  const p = ctx.plan;
  const months = r ? r.fundMonths.toFixed(1).replace(/\.0$/, "") : "";

  return (
    <div className="space-y-6">
      <PageHeader title="Save & spend" subtitle="Type an amount. See what to keep for bills, what to save and what's yours to spend." />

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
          <p className="text-xs text-muted">For money in your account, use only your everyday account, not money already in a savings account.</p>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="tax" defaultChecked={setAsideTax} className="mt-1" />
          <span>Set aside {TAX_RATE * 100}% for tax first <span className="text-muted">(freelance income just received)</span></span>
        </label>
        <button type="submit" className="btn btn-primary w-full">Work it out</button>
      </form>

      {!ctx.cycle && (
        <p className="notice text-sm">There&apos;s no cycle in use, so this can&apos;t see your bills and envelopes. Start one on Today for a split that fits your plan.</p>
      )}

      {r && amount && (
        <section className="space-y-4" aria-labelledby="split-title">
          <h2 id="split-title" className="section-title">
            Splitting <Money cents={amount} />
          </h2>

          {r.shortfall > 0 && (
            <p className="notice notice-bad text-sm">
              This doesn&apos;t cover what your plan still needs. You&apos;re <Money cents={r.shortfall} /> short, so nothing is
              left to save or spend yet. Cut an envelope or wait for the next payment before spending on extras.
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
                {TAX_RATE * 100}% is SARS&apos;s lowest bracket. Keep it apart so provisional tax isn&apos;t a surprise.
              </SplitRow>
            )}
            <SplitRow swatch="bg-muted" label="Keep for bills and needs" cents={r.needs} share={pct(r.needs, amount)} testId="split-needs">
              {mode === "have" ? (
                <>
                  Bills still to pay (<Money cents={p.billsDue} />) plus what&apos;s left in your everyday envelopes (
                  <Money cents={p.essentialsLeft} />). Don&apos;t touch this.
                </>
              ) : p.planGap > 0 ? (
                <>This cycle&apos;s plan is <Money cents={p.planGap} /> short. Fund that first so every bill and envelope is covered.</>
              ) : (
                <>This cycle&apos;s plan is already fully funded, so nothing is needed here.</>
              )}
            </SplitRow>
            <SplitRow swatch="bg-good" label="Save" cents={r.save} share={pct(r.save, amount)} testId="split-save">
              {r.stage === "short" ? (
                <>Nothing to save until your needs are covered.</>
              ) : r.stage === "starter" ? (
                <>
                  Your savings (<Money cents={p.emergencyFund} />) cover less than one month of essentials (
                  <Money cents={p.monthlyEssentials} /> a month). Until they do, half of what&apos;s free goes to savings.
                </>
              ) : r.stage === "building" ? (
                <>
                  Your savings cover {months} months of essentials. With income that changes month to month, aim for{" "}
                  {TARGET_MONTHS}. Saving 40% of what&apos;s free matches the 50/30/20 rule&apos;s 20 for savings to 30 for wants.
                </>
              ) : (
                <>
                  You have {months} months of essentials saved, past the {TARGET_MONTHS}-month goal. Keep saving 40%, and think
                  about a tax-free savings account or retirement annuity for money you won&apos;t need soon.
                </>
              )}
            </SplitRow>
            <SplitRow swatch="bg-accent" label="Yours to spend" cents={r.personal} share={pct(r.personal, amount)} testId="split-personal">
              {r.personal > 0 ? (
                <>
                  Spend it on anything, guilt-free: about <Money cents={r.personalPerDay} /> a day for the {p.daysLeft}{" "}
                  {p.daysLeft === 1 ? "day" : "days"} left.
                  {mode === "have" && ctx.personalLeft > r.personal && (
                    <> Your personal envelopes still hold <Money cents={ctx.personalLeft} />, more than this: try to spend only this much.</>
                  )}
                </>
              ) : (
                <>Nothing spare for extras right now.</>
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
              To act on it, move {formatZAR(r.save)} to your savings account today, then add it to a pot on{" "}
              <Link href="/reserves" className="link">Reserves</Link>. Saving first means it doesn&apos;t get spent by accident.
            </p>
          ) : null}
        </section>
      )}

      <section className="space-y-3 text-sm" aria-labelledby="how-title">
        <h2 id="how-title" className="section-title">How it works</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li><strong>Needs first.</strong> Bills and everyday envelopes your plan already counts on are kept aside.</li>
          <li>
            <strong>Pay yourself first.</strong> Of what&apos;s left, savings come before treats. The 50/30/20 rule gives 20 to
            savings and 30 to wants, so 40% of the free money is saved.
          </li>
          <li>
            <strong>Emergency fund first.</strong> Until your savings cover one month of essentials, half the free money is
            saved. The goal is 3 to 6 months; with freelance income, aim for 6.
          </li>
          <li>
            <strong>Tax, if it applies.</strong> Freelance income over R99 000 a year is taxed and paid as provisional tax.
            Setting {TAX_RATE * 100}% aside covers the lowest bracket. Check your real rate with SARS or a tax practitioner.
          </li>
        </ol>
        <p className="text-muted">
          These are guidelines, not rules. If rent takes more than half your income, the split will be tighter, and that&apos;s
          normal. Savings here means your Reserves.
        </p>
        <details>
          <summary className="link cursor-pointer">Sources</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {SOURCES.map((s) => (
              <li key={s.href}><a href={s.href} className="link" target="_blank" rel="noreferrer">{s.label}</a></li>
            ))}
          </ul>
        </details>
      </section>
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
