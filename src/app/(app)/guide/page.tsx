import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";

export const metadata = { title: "Guide" };

const CONTENTS = [
  { id: "idea", label: "The idea in one minute" },
  { id: "daily", label: "Every day: log and tick" },
  { id: "income", label: "When money comes in" },
  { id: "split", label: "How much to save and spend" },
  { id: "weekly", label: "Once a week: check against your bank" },
  { id: "month-end", label: "When a cycle ends" },
  { id: "lending", label: "Lending and money back" },
  { id: "planning", label: "Changing your plan" },
  { id: "words", label: "What the words mean" },
  { id: "questions", label: "Questions" },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-4 space-y-3">
      <h2 id={`${id}-title`} className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="list-decimal space-y-1.5 pl-5">{children}</ol>;
}

function Q({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="card">
      <summary className="cursor-pointer font-medium">{q}</summary>
      <div className="mt-2 space-y-2 text-muted">{children}</div>
    </details>
  );
}

export default function GuidePage() {
  return (
    <div className="guide space-y-8 leading-relaxed">
      <PageHeader title="How Money Desk works" />

      <nav aria-label="On this page" className="card">
        <ol className="link-list text-sm">
          {CONTENTS.map((c, i) => (
            <li key={c.id}>
              <a href={`#${c.id}`} className="gap-2">
                <span className="w-5 text-muted">{i + 1}.</span>
                <span className="link">{c.label}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <Section id="idea" title="The idea in one minute">
        <p>A <strong>cycle</strong> runs from payday to the day before the next one, named after the month it ends in.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Bills</strong> and <strong>savings</strong>: paid once. Tick them off.</li>
          <li><strong>Envelopes</strong>: spent bit by bit. Log what you spend.</li>
        </ul>
        <p><strong>Left in pocket</strong> is what&apos;s still to go out. New cycles copy <Link href="/recurring" className="link">Recurring</Link> and start by themselves.</p>
      </Section>

      <Section id="daily" title="Every day: log and tick">
        <Steps>
          <li>Spent? Tap <strong>+ Log</strong>, type the amount, pick the envelope.</li>
          <li>Paid a bill? Tick it on Today.</li>
          <li>Check <strong>Needs attention</strong>.</li>
        </Steps>
      </Section>

      <Section id="income" title="When money comes in">
        <Steps>
          <li>Record it on <Link href="/income" className="link">Income</Link>.</li>
          <li>Tap <strong>Allocate</strong> and give every rand a job.</li>
        </Steps>
      </Section>

      <Section id="split" title="How much to save and spend">
        <p><Link href="/split" className="link">Save &amp; spend</Link> splits any amount: bills first, then savings, then yours to spend.</p>
      </Section>

      <Section id="weekly" title="Once a week: check against your bank">
        <p>Type your bank balance into <strong>Check against bank</strong> on Today. Extra money gets a job; missing money is usually spending you didn&apos;t log.</p>
      </Section>

      <Section id="month-end" title="When a cycle ends">
        <p>The new cycle starts by itself. Move any leftover to Ready to allocate, then close the old cycle.</p>
      </Section>

      <Section id="lending" title="Lending and money back">
        <p>When logging, choose <strong>Lent</strong> for money you&apos;ll get back, and <strong>Got back</strong> when it returns. Loans don&apos;t count as spent.</p>
      </Section>

      <Section id="planning" title="Changing your plan">
        <ul className="list-disc space-y-1 pl-5">
          <li>Every month: <Link href="/recurring" className="link">Recurring</Link>.</li>
          <li>One month: open it on <Link href="/cycles" className="link">Cycles</Link>.</li>
        </ul>
      </Section>

      <Section id="words" title="What the words mean">
        <dl className="card grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="font-semibold">Pocket</dt>
          <dd className="text-muted">Money set aside for the cycle.</dd>
          <dt className="font-semibold">Ready to allocate</dt>
          <dd className="text-muted">Income without a job yet.</dd>
          <dt className="font-semibold">Safe per day</dt>
          <dd className="text-muted">Envelope money ÷ days left.</dd>
          <dt className="font-semibold">Reserves</dt>
          <dd className="text-muted">Savings pots.</dd>
        </dl>
      </Section>

      <Section id="questions" title="Questions">
        <div className="space-y-3">
          <Q q="I logged something wrong.">
            <p>Tap <strong>Undo</strong>, or delete it on <Link href="/history" className="link">History</Link>.</p>
          </Q>
          <Q q="Can Money Desk remind me?">
            <p>Yes: <Link href="/settings#notifications" className="link">Settings</Link> → Turn on notifications.</p>
          </Q>
          <Q q="How do I put it on my home screen?">
            <p>iPhone: Safari → Share → Add to Home Screen. Android: Chrome → ⋮ → Install app.</p>
          </Q>
          <Q q="Can someone else see my money?">
            <p>No. Your PIN opens only your Money Desk.</p>
          </Q>
        </div>
      </Section>

      <p className="text-center text-sm text-muted">
        <Link href="/" className="link tap">Back to Today</Link>
      </p>
    </div>
  );
}
