import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { StartTourButton } from "@/components/StartTourButton";
import { GuideTour } from "./GuideTour";

export const metadata = { title: "Guide" };

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-4 space-y-3">
      <h2 id={`${id}-title`} className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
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
      <PageHeader title="How Money Desk works" subtitle="Seven quick steps. Try each one." />

      <section className="tour-start" aria-labelledby="tour-start-title">
        <div className="min-w-0">
          <h2 id="tour-start-title" className="font-semibold">Take the tour</h2>
          <p className="text-sm text-muted">A guide walks you through the real app, one part at a time. About a minute.</p>
        </div>
        <StartTourButton>Start</StartTourButton>
      </section>

      <GuideTour />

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
          <dt className="font-semibold">Room</dt>
          <dd className="text-muted">What a day can take: envelope money ÷ days left.</dd>
          <dt className="font-semibold">Planned</dt>
          <dd className="text-muted">Held for a day plan; logged when you tick it.</dd>
          <dt className="font-semibold">Needs, wants</dt>
          <dd className="text-muted">Categories follow Stats SA&apos;s CPI groups. A gym is a want, by that standard.</dd>
        </dl>
      </Section>

      <Section id="questions" title="Questions">
        <div className="space-y-3">
          <Q q="I logged something wrong.">
            <p>Tap <strong>Undo</strong>, or delete it on <Link href="/history" className="link">History</Link>.</p>
          </Q>
          <Q q="Does planning move money?">
            <p>No. A plan only holds the amount back from its envelope. Ticking it off logs the spend; unticking or Undo puts it back.</p>
          </Q>
          <Q q="Where do the tips on Insights come from?">
            <p>50/30/20 (Warren &amp; Tyagi), the 20/10 debt rule (Experian, Chase), and six months&apos; emergency fund for freelance income (Sanlam). You get at most four at a time.</p>
          </Q>
          <Q q="Can I set up next month early?">
            <p>Yes. On <Link href="/allocate?cycle=next" className="link">Allocate</Link>, tap next month&apos;s chip, set it up, then fund it whenever you like.</p>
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
