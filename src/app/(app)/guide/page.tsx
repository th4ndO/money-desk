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
      <PageHeader title="How Money Desk works" subtitle="Everything you need, in about two minutes." />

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
        <p>
          Money Desk works in <strong>cycles</strong>: from the day you get paid to the day before you&apos;re paid
          next. A cycle from 23 October to 22 November is called <em>November</em>, after the month it ends in.
        </p>
        <p>Each cycle has a plan, made of three kinds of things:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Bills</strong>: paid once, on a set day (rent, Wi-Fi, subscriptions). You tick them off.</li>
          <li><strong>Savings</strong>: like a bill you pay to yourself. Also ticked off.</li>
          <li><strong>Envelopes</strong>: money you spend bit by bit (groceries, transport, personal). You log spending against them.</li>
        </ul>
        <p>
          The <strong>pocket</strong> is the money set aside for the whole cycle. <strong>Left in pocket</strong>, the
          big number on Today, is what hasn&apos;t gone out yet.
        </p>
        <p>
          Your regular bills and envelopes live on <Link href="/recurring" className="link">Recurring</Link>. Every new
          cycle is copied from there and <strong>starts by itself</strong> on your start day.
        </p>
      </Section>

      <Section id="daily" title="Every day: log and tick">
        <Steps>
          <li>
            Spent something? Tap the round <strong>+ Log</strong> button in the middle of the bottom bar. Type the amount,
            tap the envelope it came from (your most-used ones are buttons), and save. Typed it wrong? Tap{" "}
            <strong>Undo</strong> on the message that appears.
          </li>
          <li>Paid a bill? Open <Link href="/" className="link">Today</Link> and tap the box next to it to tick it off.</li>
          <li>
            Glance at <strong>Needs attention</strong>. It lists bills that are late or due soon, envelopes that are
            running low or over, and anything you&apos;ve forgotten. Late bills you already paid can all be ticked with
            one button.
          </li>
        </Steps>
        <p className="text-sm text-muted">
          Tip: add Money Desk to your home screen (see <a href="#questions" className="link">Questions</a>). Press and
          hold its icon for a <strong>Log spending</strong> shortcut.
        </p>
      </Section>

      <Section id="income" title="When money comes in">
        <Steps>
          <li>Go to <Link href="/income" className="link">Income</Link> and record it: amount, date, where it came from.</li>
          <li>
            It now waits in <strong>Ready to allocate</strong>. Tap <strong>Allocate</strong> and give every rand a job:
            top up an envelope, fund this cycle&apos;s plan, put some in a reserve, or set it aside for next cycle.
          </li>
        </Steps>
        <p>
          Money with no job yet stays in Ready to allocate, so it&apos;s never lost or counted twice. If you allocate by
          mistake, undo it on <Link href="/history" className="link">History</Link>.
        </p>
      </Section>

      <Section id="split" title="How much to save and spend">
        <p>
          Open <Link href="/split" className="link">Save &amp; spend</Link> (on More), type an amount and say whether it&apos;s
          what&apos;s in your account now or money you just received. It shows three parts:
        </p>
        <Steps>
          <li><strong>Keep for bills and needs</strong>: what your plan still has to pay. This comes first.</li>
          <li>
            <strong>Save</strong>: half of what&apos;s left while your reserves hold less than a month of essentials, then 40%
            (the 50/30/20 rule&apos;s 20 for savings to 30 for wants). The goal is 6 months of essentials, because freelance
            income goes up and down.
          </li>
          <li><strong>Yours to spend</strong>: the rest, with a per-day figure for the days left.</li>
        </Steps>
        <p>
          For money you just received, tick tax if it&apos;s freelance income (18% is SARS&apos;s lowest bracket), then tap{" "}
          <strong>Record and split it</strong> to record the income and give it those jobs in one step.
        </p>
      </Section>

      <Section id="weekly" title="Once a week: check against your bank">
        <p>
          On Today, type what your banking app shows into <strong>Check against bank</strong>. Money Desk compares it with
          what it expects you to have:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Matches</strong>: you&apos;re done.
          </li>
          <li>
            <strong>More in the bank</strong> than expected: money Money Desk doesn&apos;t know about. Put it in a{" "}
            <strong>Free money</strong> envelope (then log spending from it like any other), or send it to Ready to
            allocate.
          </li>
          <li>
            <strong>Less in the bank</strong>: usually spending you forgot to log. Log it against the right envelopes,
            then check again. Or record the difference as unplanned spending in one tap.
          </li>
        </ul>
        <p>This is also the fastest way to catch up after a few days of not logging.</p>
      </Section>

      <Section id="month-end" title="When a cycle ends">
        <Steps>
          <li>On your start day, the new cycle begins on its own, copied from Recurring.</li>
          <li>
            If money was left over, Today shows <strong>Left over from</strong> last cycle. Tap{" "}
            <strong>Add to Ready to allocate</strong> to give it a new job.
          </li>
          <li>
            Needs attention will remind you to <strong>close</strong> the old cycle. Open it, look over how it went, and
            close it so nothing more lands in it by mistake. You can reopen it later if you need to.
          </li>
        </Steps>
      </Section>

      <Section id="lending" title="Lending and money back">
        <p>Under Log spending, choose what happened:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Spent</strong>: gone for good.</li>
          <li><strong>Lent</strong>: you gave someone money and expect it back. Say who. It shows under <strong>Owed to you</strong>.</li>
          <li>
            <strong>Got back</strong>: money returned. Pick the loan it repays, and it goes back into the envelope it came
            from. A refund from a shop also counts here.
          </li>
        </ul>
        <p>A loan isn&apos;t counted as spent, so your spending stays honest.</p>
      </Section>

      <Section id="planning" title="Changing your plan">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>For every cycle from now on</strong>: change it on <Link href="/recurring" className="link">Recurring</Link>.
            Cycles that already exist keep their own copy.
          </li>
          <li>
            <strong>For one cycle only</strong>: open it from <Link href="/cycles" className="link">Cycles</Link> (on More, or tap the month&apos;s name on Today) and edit the
            amounts there, or add a one-off item.
          </li>
          <li>
            <strong>Saving up for something</strong>: put it on the <Link href="/wishlist" className="link">Wish list</Link>,
            and keep longer-term money in <Link href="/reserves" className="link">Reserves</Link>.
          </li>
          <li>
            <strong>How long your money lasts</strong>: Income shows your runway, based on your bank balance and
            your plan.
          </li>
        </ul>
      </Section>

      <Section id="words" title="What the words mean">
        <dl className="card grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="font-semibold">Cycle</dt>
          <dd className="text-muted">Pay day to the day before next pay day.</dd>
          <dt className="font-semibold">Pocket</dt>
          <dd className="text-muted">All the money set aside for this cycle.</dd>
          <dt className="font-semibold">Left in pocket</dt>
          <dd className="text-muted">Pocket minus bills paid and money spent or lent (plus money you got back).</dd>
          <dt className="font-semibold">Envelope</dt>
          <dd className="text-muted">Money for spending bit by bit. Shows what&apos;s left, or how much it&apos;s over.</dd>
          <dt className="font-semibold">Unplanned</dt>
          <dd className="text-muted">Spending that didn&apos;t come from any envelope.</dd>
          <dt className="font-semibold">Ready to allocate</dt>
          <dd className="text-muted">Income that hasn&apos;t been given a job yet.</dd>
          <dt className="font-semibold">Safe per day</dt>
          <dd className="text-muted">What&apos;s left in your envelopes, divided by the days left in the cycle.</dd>
          <dt className="font-semibold">Reserves</dt>
          <dd className="text-muted">Longer-term pots, like an emergency fund.</dd>
          <dt className="font-semibold">On track</dt>
          <dd className="text-muted">Nothing over, and the plan fits the pocket.</dd>
          <dt className="font-semibold">Envelopes over</dt>
          <dd className="text-muted">At least one envelope has spent more than it had.</dd>
          <dt className="font-semibold">Plan exceeds pocket</dt>
          <dd className="text-muted">The plan costs more than the money set aside. Fund it from Ready to allocate, or trim it.</dd>
          <dt className="font-semibold">Overspent</dt>
          <dd className="text-muted">More has gone out than the whole pocket.</dd>
        </dl>
      </Section>

      <Section id="questions" title="Questions">
        <div className="space-y-3">
          <Q q="I logged something wrong.">
            <p>
              Straight after saving, tap <strong>Undo</strong>. Later, tap the envelope on Today to see its entries, delete
              the wrong one and log it again. Everything is also on <Link href="/history" className="link">History</Link>.
            </p>
          </Q>
          <Q q="I haven't logged anything for days.">
            <p>
              Use <strong>Check against bank</strong> on Today. It shows exactly how much is unaccounted for, and you can
              log it in one go or piece by piece.
            </p>
          </Q>
          <Q q="An envelope ran out. What now?">
            <p>
              Move money in: from Ready to allocate on <Link href="/allocate" className="link">Allocate</Link>, or by
              lowering another envelope on the cycle&apos;s page and raising this one.
            </p>
          </Q>
          <Q q="Why can't I change an old cycle?">
            <p>It&apos;s closed. Open it on Cycles and tap Reopen cycle, make the change, then close it again.</p>
          </Q>
          <Q q="How do I put Money Desk on my home screen?">
            <p><strong>iPhone</strong>: open it in Safari, tap Share, then Add to Home Screen.</p>
            <p><strong>Android</strong>: open it in Chrome, tap the ⋮ menu, then Add to Home screen or Install app.</p>
            <p>After an update, close the app completely and open it again to get the new version.</p>
          </Q>
          <Q q="Can Money Desk remind me?">
            <p>
              Yes. On <Link href="/settings#notifications" className="link">Settings</Link>, tap{" "}
              <strong>Turn on notifications</strong>. You&apos;ll get one short note around 7am on days something needs you:
              bills due, nothing logged for 3 days, the Sunday bank check, or a new cycle. Tap <strong>Send a test</strong> to
              check it works.
            </p>
            <p>
              On iPhone, add Money Desk to your Home Screen first and turn notifications on from there. By default the lock
              screen shows only how many bills are due, not their names or amounts.
            </p>
          </Q>
          <Q q="Can someone else see my money?">
            <p>
              No. Each person&apos;s PIN opens their own Money Desk, and nobody else&apos;s. Change your PIN in{" "}
              <Link href="/settings" className="link">Settings</Link>.
            </p>
          </Q>
          <Q q="How do I keep a copy of my data?">
            <p>In Settings, download a full backup. You can also download spreadsheets (CSV) of each part.</p>
          </Q>
        </div>
      </Section>

      <p className="text-center text-sm text-muted">
        <Link href="/" className="link tap">Back to Today</Link>
      </p>
    </div>
  );
}
