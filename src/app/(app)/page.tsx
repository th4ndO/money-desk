import Link from "next/link";
import { BillRow } from "@/components/BillRow";
import { EnvelopeBars } from "@/components/EnvelopeBars";
import { OwedToYou } from "@/components/OwedToYou";
import { getCycleExtras } from "@/lib/envelope-history";
import { ForwardLogHash } from "@/components/ForwardLogHash";
import { CountUp } from "@/components/CountUp";
import { Money } from "@/components/Money";
import { Pill } from "@/components/Pill";
import { StartCycleButton } from "@/components/StartCycleButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { requireUser } from "@/lib/auth";
import { generateCycleItems, plannedTotal, proposeCycleForToday } from "@/lib/cycles";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BankCheckCard } from "@/components/BankCheckCard";
import { AttentionList } from "@/components/AttentionList";
import { PushNudge } from "@/components/PushNudge";
import { StarterForm } from "@/components/StarterForm";
import { StartDayForm } from "@/app/(app)/settings/forms";
import { needsAttention } from "@/lib/attention";
import { isOwnerEmail } from "@/lib/env";
import { daysSinceCheck } from "@/lib/bank-check";
import { getBankCheck } from "@/lib/bank-check-data";
import { ensureCurrentCycle } from "@/lib/cycle-start";
import { asRecurringItems, getCycleBundle, getNextOpenCycle, getPreviousCycle, getReadyToAllocate, getRecurring, getSettings, leftoverSource } from "@/lib/data";
import type { CycleRow } from "@/lib/types";
import { type DayPlanRow, earmarks, isOpen } from "@/lib/day-plan";
import { formatDate, formatShortDate, todayJHB } from "@/lib/dates";
import { healthTone, summariseCycle } from "@/lib/summary";

export const metadata = { title: "Today" };

export default async function Dashboard() {
  const { supabase } = await requireUser();
  const today = todayJHB();
  // Starts the cycle by itself when its first day comes.
  // In turn, not together: starting a cycle can take its plan from Ready to allocate.
  const covering = await ensureCurrentCycle(supabase, today);
  const ready = await getReadyToAllocate(supabase);

  // No cycle covers today but one is coming (e.g. next month was started early): work in that one.
  const upcoming = covering ? null : await getNextOpenCycle(supabase, today);
  if (!covering && !upcoming) return <NoCycle today={today} />;

  // Once today's cycle is closed, look ahead to the next one instead of
  // showing a read-only cycle for its last few hours.
  const ahead = upcoming ?? (covering?.closed_at ? await getNextOpenCycle(supabase, covering.end_date) : null);
  const current = ahead ?? covering!;

  const [bundle, extras, previous, bank, lastEntryOn, plansRes] = await Promise.all([
    getCycleBundle(supabase, current.id),
    getCycleExtras(supabase, current.id),
    getPreviousCycle(supabase, current.start_date),
    getBankCheck(supabase, current, today),
    lastEntryDay(supabase),
    supabase.from("day_plans").select("date, amount_cents, cycle_item_id, transaction_id, skipped").eq("cycle_id", current.id),
  ]);
  const leftover = previous ? await previousLeftover(supabase, previous, today) : null;
  if (!bundle) return <NoCycle today={today} />;
  const { cycle, items, transactions } = bundle;
  const s = summariseCycle(cycle, items, transactions, today);
  const closed = cycle.closed_at !== null;
  const plans = (plansRes.data ?? []) as Pick<DayPlanRow, "date" | "amount_cents" | "cycle_item_id" | "transaction_id" | "skipped">[];
  const held = earmarks(plans as DayPlanRow[], today);
  const todayPlans = plans.filter((p) => p.date === today && !p.skipped);
  const todayOpen = todayPlans.filter(isOpen);
  const stalePlans = plans.filter((p) => p.date < today && isOpen(p)).length;
  const unfunded = !closed && s.health === "Not funded";
  const spentPct = s.pocket > 0 ? Math.min(100, Math.max(0, Math.round((s.spent / s.pocket) * 100))) : 0;
  const attention = closed
    ? []
    : needsAttention({
        today,
        cycle,
        items,
        envelopes: s.envelopes,
        daysLeft: s.daysLeft,
        unclosedPrevious: previous && !previous.closed_at && previous.end_date < today ? previous : null,
        lastEntryOn,
      });

  return (
    <div className="space-y-6">
      <ForwardLogHash />
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">{greeting()}</p>
          <h1 className="text-3xl leading-tight">
            <Link href={`/cycles/${cycle.id}`} className="tap hover:underline">{cycle.name}</Link>
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>
              {formatShortDate(cycle.start_date)} – {formatShortDate(cycle.end_date)}
              {ahead && ` · starts ${formatShortDate(cycle.start_date)}`}
            </span>
            {closed ? <Pill tone="neutral">Closed</Pill> : <Pill tone={healthTone(s.health)}>{s.health}</Pill>}
          </p>
        </div>
        <div className="flex flex-none gap-2">
          <ThemeToggle />
          <Link href="/guide" className="icon-btn" aria-label="How Money Desk works">
            <Icon d="M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8v.3M12 17v.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />
          </Link>
        </div>
      </header>

      {ahead && (
        <p className="notice text-sm">
          {covering ? `${covering.name} is closed. ` : `${cycle.name} starts ${formatShortDate(cycle.start_date)}. `}
          New spending is dated {formatShortDate(cycle.start_date)}.
        </p>
      )}

      {unfunded ? (
        <section className="hero" aria-labelledby="left-label" data-tour="today-hero">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <p id="left-label" className="text-sm font-medium text-white/85">Not funded yet</p>
            {!ahead && <span className="hero-chip">{s.daysLeft} {s.daysLeft === 1 ? "day" : "days"} left</span>}
          </div>
          {s.planned > 0 ? (
            <>
              <p className="hero-amount relative z-10 mt-3">
                <CountUp cents={s.planned} />
              </p>
              <p className="relative z-10 mt-2 text-sm text-white/85">
                needed for {cycle.name.split(" ")[0]}&apos;s plan
                {ready > 0 && <> · <Money cents={ready} /> ready to allocate</>}
              </p>
            </>
          ) : (
            <p className="relative z-10 mt-3 text-sm text-white/85">
              Give {cycle.name.split(" ")[0]} its money to see what&apos;s left and a safe amount per day.
            </p>
          )}
          <Link href={`/allocate?cycle=${cycle.id}`} className="btn hero-btn relative z-10 mt-4">Allocate</Link>
        </section>
      ) : (
        <section className="hero" aria-labelledby="left-label" data-tour="today-hero">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <p id="left-label" className="text-sm font-medium text-white/85">Left in pocket</p>
            {!closed && !ahead && <span className="hero-chip">{s.daysLeft} {s.daysLeft === 1 ? "day" : "days"} left</span>}
          </div>
          <p className="hero-amount relative z-10 mt-3">
            <CountUp cents={s.left} signed />
          </p>
          <p className="relative z-10 mt-2 text-sm text-white/85">
            <Money cents={s.spent} /> spent of <Money cents={s.pocket} />
          </p>
          <div className="bar-wrap relative z-10 mt-3">
            <div
              className="bar"
              role="meter"
              aria-label="Share of the pocket spent"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={spentPct}
            >
              <span style={{ width: `${spentPct}%` }} />
            </div>
          </div>
          <dl className="hero-stats relative z-10">
            <div>
              <dt>Safe per day</dt>
              <dd><Money cents={s.safePerDay} /></dd>
            </div>
            <div>
              <dt>Bills paid</dt>
              <dd className="money">{s.billsPaidCount}/{s.billsCount}</dd>
            </div>
            <div>
              <dt>Still due</dt>
              <dd><Money cents={s.billsDue} /></dd>
            </div>
          </dl>
        </section>
      )}

      <nav className="quick" aria-label="Shortcuts" data-tour="today-quick">
        <Link href={`/allocate?cycle=${cycle.id}`}>
          <span className="quick-icon"><Icon d="M12 5v14M5 12h14" /></span>
          Allocate
        </Link>
        <Link href={bank.balance !== null ? `/split?mode=have&amount=${bank.balance / 100}` : "/split"}>
          <span className="quick-icon"><Icon d="M12 3v18M17 6.5c-.8-1.4-2.6-2.5-5-2.5-3 0-5 1.5-5 3.7 0 5 10 2.6 10 7.6 0 2.2-2 3.7-5 3.7-2.6 0-4.5-1.2-5.2-2.8" /></span>
          Save &amp; spend
          {bank.balance !== null && <span className="sr-only"> for <Money cents={bank.balance} /></span>}
        </Link>
        <a href="#bank">
          <span className="quick-icon"><Icon d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18M12 3l9 5H3z" /></span>
          Bank check
        </a>
        <Link href="/income">
          <span className="quick-icon"><Icon d="M12 3.5v10m0 0-3.5-3.5M12 13.5l3.5-3.5M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14" /></span>
          Income
        </Link>
      </nav>

      {lastEntryOn === null && !closed && (
        <section className="notice space-y-1 text-sm" aria-label="First steps">
          <p><Link href="/income" className="link">Add your money</Link>, then tap <strong>Log</strong> when you spend.</p>
        </section>
      )}

      <AttentionList
        items={attention}
        cycleId={cycle.id}
        money={{
          cycleId: cycle.id,
          // While the cycle has no money at all, the top card asks for it instead.
          ready: unfunded && ready > 0 ? 0 : ready,
          unfunded: !closed && !unfunded && s.planned > s.pocket ? s.planned - s.pocket : 0,
          leftover: leftover && { cycleId: leftover.id, name: leftover.name, left: leftover.left, carried: leftover.carried },
        }}
      />

      <PushNudge />

      {!closed && (todayPlans.length > 0 || stalePlans > 0) && (
        <Link href="/plan" className="card flex items-center gap-3" data-tour="today-plan">
          <span aria-hidden className="icon-tile tone-info h-10 w-10">
            <Icon d="M8 3v3M16 3v3M4 8h16M5 5h14v15H5zM9 14l2 2 4-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {todayOpen.length > 0
                ? `${todayOpen.length} planned today`
                : todayPlans.length > 0
                  ? "Today's plan is done"
                  : "Plans to tick off"}
            </span>
            <span className="block text-sm text-muted">
              {todayOpen.length > 0 && (
                <>
                  <Money cents={todayOpen.reduce((t, p) => t + p.amount_cents, 0)} /> to go
                  {todayPlans.length > todayOpen.length && ` · ${todayPlans.length - todayOpen.length} done`}
                </>
              )}
              {todayOpen.length === 0 && todayPlans.length > 0 && `${todayPlans.length} ticked off`}
              {stalePlans > 0 && `${todayPlans.length > 0 ? " · " : ""}${stalePlans} from earlier`}
            </span>
          </span>
          <span className="btn btn-secondary btn-sm">Open</span>
        </Link>
      )}

      {!closed && (
        <BankCheckCard
          check={bank.check}
          balance={bank.balance}
          balanceOn={bank.balanceOn}
          today={today}
          daysSince={daysSinceCheck(bank.balanceOn, today)}
        />
      )}

      <OwedToYou loans={extras.loans} />

      <section aria-labelledby="next-title">
        <div className="section-head">
          <h2 id="next-title" className="section-title">Next bills</h2>
          <Link href={`/cycles/${cycle.id}`} className="section-link">See all</Link>
        </div>
        {s.nextBills.length === 0 ? (
          <p className="list-card py-4 text-muted">All bills paid. Nice.</p>
        ) : (
          <ul className="list-card">
            {s.nextBills.map((b) => (
              <BillRow key={b.id} item={b} today={today} readOnly={closed} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="env-title">
        <div className="section-head">
          <h2 id="env-title" className="section-title">Envelopes</h2>
        </div>
        <EnvelopeBars envelopes={s.envelopes} cycleId={cycle.id} readOnly={closed} histories={extras.histories} loans={extras.loanOptions} held={held} />
        {s.unplannedSpent > 0 && (
          <p className="mt-3 text-sm text-muted">
            Plus <Money cents={s.unplannedSpent} /> unplanned
          </p>
        )}
      </section>
    </div>
  );
}

async function NoCycle({ today }: { today: string }) {
  const { supabase, user } = await requireUser();
  const [settings, recurring, existing] = await Promise.all([
    getSettings(supabase),
    getRecurring(supabase),
    supabase.from("cycles").select("start_date, end_date"),
  ]);

  if (recurring.length === 0) {
    return (
      <div className="space-y-6">
        <header>
          <h1 className="text-3xl leading-tight">Welcome to Money Desk</h1>
          <p className="mt-1 text-muted">
            Plan your money before you spend it.{" "}
            <Link href="/guide" className="link">How it works</Link>
          </p>
        </header>

        <section className="card space-y-3" aria-labelledby="step1">
          <h2 id="step1" className="font-semibold">1. When does your money month start?</h2>
          <p className="text-sm text-muted">
            Usually payday.
          </p>
          <StartDayForm day={settings.cycle_start_day} />
        </section>

        <section className="card space-y-3" aria-labelledby="step2">
          <h2 id="step2" className="font-semibold">2. What does a normal month cost you?</h2>
          <p className="text-sm text-muted">
            <strong>Bills</strong> are paid once. <strong>Envelopes</strong> are spent bit by bit. Rough amounts are fine.
          </p>
          <StarterForm />
        </section>

        <section className="card space-y-2 text-sm" aria-labelledby="step3">
          <h2 id="step3" className="font-semibold">3. Then</h2>
          <p className="text-muted">
            Add your money, allocate it, and tap Log when you spend.
          </p>
        </section>

        {isOwnerEmail(user.email) && (
          <p className="text-sm text-muted">
            Or load your own starting data in <Link href="/settings" className="link">Settings</Link>.
          </p>
        )}
      </div>
    );
  }

  const proposal = proposeCycleForToday(today, settings.cycle_start_day, existing.data ?? []);
  const items = proposal ? generateCycleItems(asRecurringItems(recurring), proposal.start_date, proposal.end_date) : [];
  const month = proposal?.name.split(" ")[0];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl leading-tight">Today</h1>
      <div className="card space-y-4">
        <p>No cycle covers today, {formatDate(today)}.</p>
        {proposal ? (
          <>
            <p className="text-muted">
              {proposal.name}: {formatDate(proposal.start_date)} – {formatDate(proposal.end_date)}. Plans{" "}
              <Money cents={plannedTotal(items)} /> from {items.length} recurring {items.length === 1 ? "item" : "items"}.
            </p>
            <StartCycleButton start={proposal.start_date} label={`Start ${month} cycle`} />
          </>
        ) : (
          <p className="text-muted">
            Switch on at least one item on <Link href="/recurring" className="link">Recurring</Link>.
          </p>
        )}
      </div>
    </div>
  );
}

/** The Johannesburg day of the most recent spending or income entry, or null if there are none. */
async function lastEntryDay(supabase: SupabaseClient): Promise<string | null> {
  const [tx, inc] = await Promise.all([
    supabase.from("transactions").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("income").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const latest = [tx.data?.created_at, inc.data?.created_at].filter(Boolean).sort().pop();
  return latest ? todayJHB(new Date(latest as string)) : null;
}

/** What was left in the previous cycle's pocket, and whether it was carried over. */
async function previousLeftover(supabase: SupabaseClient, previous: CycleRow, today: string) {
  const [bundle, carried] = await Promise.all([
    getCycleBundle(supabase, previous.id),
    supabase.from("income").select("id", { count: "exact", head: true }).eq("source", leftoverSource(previous.name)),
  ]);
  if (!bundle) return null;
  const left = summariseCycle(bundle.cycle, bundle.items, bundle.transactions, today).left;
  return {
    id: previous.id,
    name: previous.name,
    left,
    // A cycle's leftover can only be moved once the cycle is over.
    carried: (carried.count ?? 0) > 0 || today <= previous.end_date,
  };
}

function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("en-ZA", { timeZone: "Africa/Johannesburg", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
