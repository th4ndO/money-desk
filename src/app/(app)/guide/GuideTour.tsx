"use client";

import Link from "next/link";
import { useState } from "react";
import { GROUP_COLOR, categoryByKey, suggestCategory } from "@/lib/categories";
import { formatZAR } from "@/lib/money";
import { splitMoney } from "@/lib/split";

/**
 * The guide as a short walk-through: one idea per step, each with a small
 * thing to try, and "Show me" to see it on the real page.
 */

const R = (rands: number) => formatZAR(rands * 100);

function Demo({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="demo" role="group" aria-label={`Try it: ${label}`}>
      <p className="demo-tag">Try it</p>
      {children}
    </div>
  );
}

/* 1. The cycle ---------------------------------------------------------------- */
function CycleDemo() {
  const [billPaid, setBillPaid] = useState(false);
  const [spent, setSpent] = useState(0);
  const pocket = 1000, bill = 300, envelope = 700;
  const left = pocket - (billPaid ? bill : 0) - spent;
  return (
    <Demo label="pay a bill and spend from an envelope">
      <p className="text-sm text-muted">Left in pocket</p>
      <p className="demo-big" key={left}>{R(left)}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className={`demo-btn ${billPaid ? "demo-btn-on" : ""}`} onClick={() => setBillPaid(!billPaid)} aria-pressed={billPaid}>
          {billPaid ? "✓ Wi-Fi paid" : `Tick Wi-Fi ${R(bill)}`}
        </button>
        <button type="button" className="demo-btn" onClick={() => setSpent((s) => Math.min(envelope, s + 50))} disabled={spent >= envelope}>
          Spend {R(50)}
        </button>
      </div>
      <div className="bar mt-3" aria-hidden>
        <span style={{ width: `${((envelope - spent) / envelope) * 100}%`, transition: "width .4s ease" }} />
      </div>
      <p className="mt-1 text-xs text-muted">Groceries envelope: {R(envelope - spent)} of {R(envelope)} left</p>
    </Demo>
  );
}

/* 2. Allocate ------------------------------------------------------------------- */
function AllocateDemo() {
  const income = 5000;
  const [jobs, setJobs] = useState({ Bills: 0, Groceries: 0, Savings: 0 });
  const ready = income - Object.values(jobs).reduce((a, b) => a + b, 0);
  const give = (k: keyof typeof jobs) => setJobs((j) => ({ ...j, [k]: j[k] + Math.min(ready, 500) }));
  return (
    <Demo label="give every rand a job">
      <p className="text-sm text-muted">A client paid {R(income)}. Ready to allocate:</p>
      <p className={`demo-big ${ready === 0 ? "text-good" : ""}`} key={ready}>{R(ready)}</p>
      <ul className="mt-3 space-y-2">
        {(Object.keys(jobs) as (keyof typeof jobs)[]).map((k) => (
          <li key={k} className="flex items-center justify-between gap-3">
            <span className="font-medium">{k}</span>
            <span className="flex items-center gap-2">
              <span className="money text-sm">{R(jobs[k])}</span>
              <button type="button" className="demo-btn demo-btn-sm" onClick={() => give(k)} disabled={ready === 0}>
                + {R(Math.min(500, Math.max(ready, 0)) || 500)}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {ready === 0 && <p className="demo-done">Every rand has a job.</p>}
      <button type="button" className="mt-2 text-sm font-medium text-accent" onClick={() => setJobs({ Bills: 0, Groceries: 0, Savings: 0 })}>Start again</button>
    </Demo>
  );
}

/* 3. Plan the day -------------------------------------------------------------------- */
function PlanDemo() {
  const room = 250;
  const [plans, setPlans] = useState([
    { t: "Taxi to client", a: 40, done: false },
    { t: "Lunch", a: 85, done: false },
    { t: "Data bundle", a: 99, done: false },
  ]);
  const total = plans.reduce((s, p) => s + p.a, 0);
  const pct = Math.round((total / room) * 100);
  return (
    <Demo label="tick off planned spends">
      <div className="flex items-center gap-4">
        <span className={`ring ring-lg ${pct > 100 ? "ring-over" : pct >= 85 ? "ring-low" : ""}`} style={{ "--p": Math.min(100, pct) } as React.CSSProperties}>
          <span>{pct}%</span>
        </span>
        <p className="text-sm">
          <strong>{R(total)}</strong> planned of {R(room)} room today.
          <span className="block text-muted">{plans.filter((p) => p.done).length} of 3 logged</span>
        </p>
      </div>
      <ul className="mt-3 space-y-2">
        {plans.map((p, i) => (
          <li key={p.t} className="flex items-center gap-3">
            <button
              type="button"
              role="checkbox"
              aria-checked={p.done}
              aria-label={p.t}
              className={`tick tick-round ${p.done ? "tick-on" : ""}`}
              onClick={() => setPlans(plans.map((q, j) => (j === i ? { ...q, done: !q.done } : q)))}
            >
              <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4">{p.done && <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}</svg>
            </button>
            <span className={`flex-1 ${p.done ? "text-muted line-through" : ""}`}>{p.t}</span>
            <span className="money text-sm">{R(p.a)}</span>
          </li>
        ))}
      </ul>
    </Demo>
  );
}

/* 4. Categories ------------------------------------------------------------------------ */
function CategoryDemo() {
  const [note, setNote] = useState("Checkers");
  const cat = categoryByKey(suggestCategory(note) ?? "other")!;
  return (
    <Demo label="type what you bought">
      <label htmlFor="demo-note" className="label">Note</label>
      <input id="demo-note" className="input mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" placeholder="Try Uber, Netflix or Clicks" />
      <p className="mt-3 flex items-center gap-2" aria-live="polite">
        <span className="icon-tile tone-plain h-9 w-9" aria-hidden>
          <svg viewBox="0 0 24 24" className="h-[1.125rem] w-[1.125rem]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={cat.icon} /></svg>
        </span>
        <span>
          <strong>{cat.label}</strong>
          <span className="block text-xs text-muted">
            <span aria-hidden className="legend-swatch mr-1 align-middle" style={{ background: GROUP_COLOR[cat.group] }} />
            {cat.group === "need" ? "A need" : cat.group === "want" ? "A want" : "Business cost"}
          </span>
        </span>
      </p>
    </Demo>
  );
}

/* 5. Save & spend -------------------------------------------------------------------- */
function SplitDemo() {
  const [amount, setAmount] = useState(10000);
  const r = splitMoney({
    amount: amount * 100, mode: "received", billsDue: 0, essentialsLeft: 0, planGap: 300000,
    emergencyFund: 300000, monthlyEssentials: 800000, daysLeft: 20, nextNeeds: 0, nextDays: 0, setAsideTax: true,
  });
  const rows = [
    { k: "Tax (18%)", v: r.tax, c: "var(--viz-business)" },
    { k: "Bills and needs", v: r.needs, c: GROUP_COLOR.need },
    { k: "Emergency fund", v: r.emergency, c: GROUP_COLOR.save },
    { k: "Long-term savings", v: r.longTerm, c: GROUP_COLOR.save },
    { k: "Yours to spend", v: r.personal, c: GROUP_COLOR.want },
  ];
  return (
    <Demo label="drag to split money that came in">
      <label htmlFor="demo-amount" className="label flex justify-between">
        <span>A client pays</span>
        <span className="money">{R(amount)}</span>
      </label>
      <input id="demo-amount" type="range" min={1000} max={30000} step={500} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="demo-range mt-2 w-full" />
      <ul className="mt-3 space-y-1.5 text-sm">
        {rows.map((row) => (
          <li key={row.k} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span aria-hidden className="legend-swatch" style={{ background: row.c }} />
              {row.k}
            </span>
            <span className="money font-semibold">{formatZAR(row.v)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Example: R3 000 of the plan unfunded, emergency fund under a month.</p>
    </Demo>
  );
}

/* 6. Bank check -------------------------------------------------------------------- */
function BankDemo() {
  const app = 4200;
  const [bank, setBank] = useState("3900");
  const n = Number(bank.replace(/[^\d.]/g, ""));
  const diff = Number.isFinite(n) ? n - app : 0;
  return (
    <Demo label="compare with your bank">
      <p className="text-sm text-muted">Money Desk expects {R(app)} in the bank.</p>
      <label htmlFor="demo-bank" className="label mt-3 block">Your bank says (R)</label>
      <input id="demo-bank" inputMode="decimal" className="input money mt-1.5" value={bank} onChange={(e) => setBank(e.target.value)} />
      <p className="mt-3 text-sm font-medium" aria-live="polite">
        {bank === "" ? "Type a balance." : diff === 0 ? "Spot on. Nothing missing." : diff < 0 ? `${R(-diff)} is missing: usually spending you didn't log.` : `${R(diff)} extra: give it a job on Allocate.`}
      </p>
    </Demo>
  );
}

/* 7. Insights -------------------------------------------------------------------- */
function InsightsDemo() {
  const [wants, setWants] = useState(35);
  // Needs stay at half; what wants don't take is saved.
  const needs = 50;
  const savings = 50 - wants;
  const parts = [
    { k: "Needs", v: needs, c: GROUP_COLOR.need },
    { k: "Wants", v: wants, c: GROUP_COLOR.want },
    { k: "Savings", v: savings, c: GROUP_COLOR.save },
  ];
  return (
    <Demo label="move money from wants to savings">
      <div className="guide-track" aria-hidden>
        {parts.map((p) => <span key={p.k} style={{ flexGrow: p.v, background: p.c, transition: "flex-grow .3s ease" }} />)}
      </div>
      <ul className="guide-labels">
        {parts.map((p) => (
          <li key={p.k}>
            <span className="text-sm text-muted">{p.k}</span>
            <span className="text-lg font-bold">{p.v}%</span>
          </li>
        ))}
      </ul>
      <label htmlFor="demo-wants" className="label mt-3 block">Wants</label>
      <input id="demo-wants" type="range" min={10} max={50} value={wants} onChange={(e) => setWants(Number(e.target.value))} className="demo-range mt-1 w-full" />
      <p className="mt-2 text-sm font-medium" aria-live="polite">
        {savings >= 20 && wants <= 30 ? "Within 50/30/20. Nice." : wants > 30 ? "Wants over 30%: Insights would point this out." : "Savings under 20%: Insights would suggest how much more."}
      </p>
    </Demo>
  );
}

const STEPS = [
  { key: "cycle", title: "A cycle is one pay period", body: "The 1st to the end of the month. Bills get ticked once; envelopes are spent bit by bit. Left in pocket is what's still to go out.", demo: CycleDemo, show: { href: "/?tour=today-hero", label: "Show me on Today" } },
  { key: "allocate", title: "Give every rand a job", body: "Money that comes in waits in Ready to allocate until you send it to bills, envelopes, savings or next month.", demo: AllocateDemo, show: { href: "/allocate?tour=next-cycle", label: "Show me Allocate" } },
  { key: "plan", title: "Plan your day", body: "Add what you expect to spend. Each plan is held from the right envelope; tick it when it happens and it's logged.", demo: PlanDemo, show: { href: "/plan?tour=plan-add", label: "Show me Plan" } },
  { key: "log", title: "Log in a tap, sorted for you", body: "Type a note and the category follows: Checkers is groceries, Uber is transport. Change it if it's wrong.", demo: CategoryDemo, show: { href: "/log?tour=log-form", label: "Show me Log" } },
  { key: "split", title: "When a client pays", body: "Save & spend splits it: tax, what the plan still needs, your emergency fund, long-term savings, and what's yours to enjoy.", demo: SplitDemo, show: { href: "/split?tour=split-form", label: "Show me Save & spend" } },
  { key: "bank", title: "Once a week, check your bank", body: "Type your real balance. A gap usually means spending you forgot to log.", demo: BankDemo, show: { href: "/?tour=bank", label: "Show me the bank check" } },
  { key: "insights", title: "See where it goes", body: "Insights compares each cycle with 50/30/20 and names up to four things to improve.", demo: InsightsDemo, show: { href: "/insights?tour=insights-improve", label: "Show me Insights" } },
] as const;

export function GuideTour() {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const s = STEPS[step];
  const Demo = s.demo;
  const go = (n: number) => {
    setDir(n > step ? 1 : -1);
    setStep(n);
  };

  return (
    <section className="tour card" aria-roledescription="walk-through" aria-label="How Money Desk works">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase" aria-live="polite">Step {step + 1} of {STEPS.length}</p>
        <ol className="tour-dots" aria-label="Steps">
          {STEPS.map((x, i) => (
            <li key={x.key}>
              <button type="button" aria-label={`Step ${i + 1}: ${x.title}`} aria-current={i === step ? "step" : undefined} onClick={() => go(i)} className={i < step ? "seen" : ""} />
            </li>
          ))}
        </ol>
      </div>
      <div className="tour-progress" aria-hidden>
        <span style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
      </div>

      <div key={s.key} className={`tour-step ${dir > 0 ? "from-right" : "from-left"}`}>
        <h2 className="mt-4 text-xl font-semibold">{s.title}</h2>
        <p className="mt-1 text-muted">{s.body}</p>
        <Demo />
        <Link href={s.show.href} className="mt-3 inline-flex min-h-11 items-center gap-1.5 font-semibold text-accent">
          {s.show.label}
          <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </Link>
      </div>

      <div className="mt-4 flex gap-3">
        <button type="button" className="btn btn-secondary flex-1" onClick={() => go(step - 1)} disabled={step === 0}>Back</button>
        {step < STEPS.length - 1 ? (
          <button type="button" className="btn btn-primary flex-1" onClick={() => go(step + 1)}>Next</button>
        ) : (
          <Link href="/" className="btn btn-primary flex-1">Done</Link>
        )}
      </div>
    </section>
  );
}
