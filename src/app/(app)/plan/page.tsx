import Link from "next/link";
import { Money } from "@/components/Money";
import { requireUser } from "@/lib/auth";
import { categoryForEntry } from "@/lib/categories";
import { ensureCurrentCycle } from "@/lib/cycle-start";
import { getCycleBundle, getCycleCovering } from "@/lib/data";
import { addDays, formatDate, isISODate, parseISODate, todayJHB } from "@/lib/dates";
import { type DayPlanRow, earmarks, frequentSpends, isOpen, planState, roomForDay } from "@/lib/day-plan";
import { summariseCycle } from "@/lib/summary";
import { PlanForm, type QuickPlan } from "./PlanForm";
import { PlanItem, type PlanView } from "./PlanItem";

export const metadata = { title: "Plan" };

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const weekday = (iso: string) => {
  const { y, m, d } = parseISODate(iso);
  return WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
};
const PLAN_COLS = "id, cycle_id, cycle_item_id, date, title, amount_cents, category, transaction_id, skipped, sort_order";

/**
 * Plan a day: what you expect to spend, each earmarked from the right
 * envelope. Tick a plan off and it's logged for real.
 */
export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const { supabase } = await requireUser();
  const today = todayJHB();
  await ensureCurrentCycle(supabase, today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const { day: dayParam } = await searchParams;
  const day = typeof dayParam === "string" && isISODate(dayParam) && week.includes(dayParam) ? dayParam : today;

  const [cycle, weekPlans] = await Promise.all([
    getCycleCovering(supabase, day),
    supabase.from("day_plans").select("date, transaction_id, skipped").gte("date", today).lte("date", week[6]),
  ]);
  const busy = new Set((weekPlans.data ?? []).filter(isOpen).map((p) => p.date));

  const strip = (
    <nav className="day-strip" aria-label="Pick a day">
      {week.map((d, i) => (
        <Link
          key={d}
          href={i === 0 ? "/plan" : `/plan?day=${d}`}
          aria-current={d === day ? "page" : undefined}
          className="day-chip"
          scroll={false}
        >
          <span className="text-xs font-semibold uppercase">{i === 0 ? "Today" : i === 1 ? "Tmrw" : weekday(d)}</span>
          <span className="text-lg leading-none font-bold">{parseISODate(d).d}</span>
          <span aria-hidden className={`day-dot ${busy.has(d) ? "" : "invisible"}`} />
          {busy.has(d) && <span className="sr-only">(has plans)</span>}
        </Link>
      ))}
    </nav>
  );

  const header = (
    <header>
      <h1 className="text-3xl leading-tight">Plan your day</h1>
      <p className="mt-1 text-muted">Nothing moves until you tick it off.</p>
    </header>
  );

  if (!cycle) {
    return (
      <div className="space-y-6">
        {header}
        {strip}
        <p className="notice">
          No cycle covers {formatDate(day)} yet.{" "}
          <Link href="/allocate?cycle=next" className="link">Set up the next one</Link> to plan that day.
        </p>
      </div>
    );
  }

  const [bundle, plansRes, recent] = await Promise.all([
    getCycleBundle(supabase, cycle.id),
    supabase.from("day_plans").select(PLAN_COLS).eq("cycle_id", cycle.id).order("date").order("sort_order").order("created_at"),
    supabase
      .from("transactions")
      .select("note, amount_cents, date, kind, cycle_item_id")
      .gte("date", addDays(today, -90))
      .order("date", { ascending: false })
      .limit(400),
  ]);
  if (!bundle) return null;
  if (plansRes.error) throw plansRes.error;
  const plans = (plansRes.data ?? []) as DayPlanRow[];
  const { items, transactions } = bundle;
  const s = summariseCycle(cycle, items, transactions, today);
  const closed = cycle.closed_at !== null;

  const itemById = new Map(items.map((i) => [i.id, i]));
  const envelopes = s.envelopes.map((e) => ({ id: e.id, name: e.name, category: itemById.get(e.id)?.category ?? null, remaining: e.remaining }));
  const txById = new Map(transactions.map((t) => [t.id, t]));

  // Room for the day: what's in envelopes (adding back today's spending,
  // so the day is measured from its start) over the days that are left.
  const from = day < cycle.start_date ? cycle.start_date : day;
  const isToday = day === today;
  const spentToday = transactions
    .filter((t) => t.date === today && (t.kind ?? "spend") === "spend")
    .reduce((sum, t) => sum + t.amount_cents, 0);
  const spentTodayFromEnvelopes = transactions
    .filter((t) => t.date === today && (t.kind ?? "spend") === "spend" && t.cycle_item_id)
    .reduce((sum, t) => sum + t.amount_cents, 0);
  const room = roomForDay({
    envelopeRemaining: s.envelopeRemaining + (isToday ? spentTodayFromEnvelopes : 0),
    plans,
    day: from,
    today: today < cycle.start_date ? cycle.start_date : today,
    end: cycle.end_date,
  });

  const dayPlans = plans.filter((p) => p.date === day);
  const openToday = dayPlans.filter(isOpen).reduce((sum, p) => sum + p.amount_cents, 0);
  const loggedFromPlans = new Set(dayPlans.map((p) => p.transaction_id).filter(Boolean));
  // Today: everything spent so far plus what's still planned.
  const dayTotal = openToday + (isToday ? spentToday : dayPlans.filter((p) => p.transaction_id).reduce((sum, p) => sum + (txById.get(p.transaction_id!)?.amount_cents ?? 0), 0));
  const offPlan = isToday ? transactions.filter((t) => t.date === today && (t.kind ?? "spend") === "spend" && !loggedFromPlans.has(t.id)).reduce((sum, t) => sum + t.amount_cents, 0) : 0;
  const pct = room > 0 ? Math.round((dayTotal / room) * 100) : dayTotal > 0 ? 101 : 0;
  const tone = pct > 100 ? "ring-over" : pct >= 85 ? "ring-low" : "";

  const toView = (p: DayPlanRow): PlanView => {
    const item = p.cycle_item_id ? itemById.get(p.cycle_item_id) : undefined;
    const tx = p.transaction_id ? txById.get(p.transaction_id) : undefined;
    return {
      id: p.id,
      title: p.title,
      amount: p.amount_cents,
      category: categoryForEntry({ category: p.category, note: p.title }, item ? { name: item.name, category: item.category } : null),
      envelope: item?.name ?? "Unplanned",
      state: planState(p),
      transactionId: p.transaction_id,
      logged: tx ? tx.amount_cents : null,
    };
  };
  const views = dayPlans.map(toView);
  const stale = plans
    .filter((p) => p.date < today && isOpen(p))
    .map((p) => {
      const v = toView(p);
      return { ...v, envelope: `${v.envelope} · ${weekday(p.date)} ${parseISODate(p.date).d}` };
    });

  // What the plans hold back, envelope by envelope (today onwards).
  const held = earmarks(plans, today);
  const after = envelopes
    .filter((e) => held.has(e.id))
    .map((e) => ({ ...e, held: held.get(e.id)!, after: e.remaining - held.get(e.id)! }));
  const unplannedHeld = held.get("") ?? 0;

  // Usual spends from the last 90 days, matched to this cycle's envelopes by name.
  const allItemIds = [...new Set((recent.data ?? []).map((t) => t.cycle_item_id).filter(Boolean))] as string[];
  const { data: recentItems } = allItemIds.length
    ? await supabase.from("cycle_items").select("id, name").in("id", allItemIds)
    : { data: [] as { id: string; name: string }[] };
  const nameOf = new Map((recentItems ?? []).map((i) => [i.id, i.name]));
  const envByName = new Map(envelopes.map((e) => [e.name.toLowerCase(), e.id]));
  const quick: QuickPlan[] = frequentSpends(
    (recent.data ?? []).map((t) => ({ ...t, envelope: t.cycle_item_id ? nameOf.get(t.cycle_item_id) ?? null : null })),
  ).map((f) => ({ title: f.title, amount: f.amount, envelopeId: f.cycleItemName ? envByName.get(f.cycleItemName.toLowerCase()) ?? null : null }));

  const dayLabel = isToday ? "Today" : day === addDays(today, 1) ? "Tomorrow" : `${weekday(day)} ${formatDate(day).replace(/ \d{4}$/, "")}`;

  return (
    <div className="space-y-6">
      {header}
      {strip}

      <section className="card flex items-center gap-4" aria-labelledby="room-title" data-tour="plan-room">
        <span
          className={`ring ring-lg ${tone}`}
          style={{ "--p": Math.min(100, pct) } as React.CSSProperties}
          role="meter"
          aria-label={`${dayLabel}: ${pct}% of the day's room`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, pct)}
        >
          <span>{pct > 100 ? "Over" : `${pct}%`}</span>
        </span>
        <div className="min-w-0">
          <h2 id="room-title" className="text-sm font-medium text-muted">{dayLabel}{closed ? " (cycle closed)" : ""}</h2>
          <p className="text-2xl leading-tight font-bold">
            <Money cents={dayTotal} /> <span className="text-base font-medium text-muted">of <Money cents={room} /></span>
          </p>
          <p className="text-sm text-muted">
            {dayTotal > room
              ? <span className="font-medium text-bad"><Money cents={dayTotal - room} /> over the day&apos;s room</span>
              : room > 0
                ? <>Room left: <Money cents={room - dayTotal} /></>
                : "No room left in envelopes"}
            {offPlan > 0 && <> · <Money cents={offPlan} /> logged off-plan</>}
          </p>
        </div>
      </section>

      {isToday && stale.length > 0 && !closed && (
        <section aria-labelledby="stale-title">
          <h2 id="stale-title" className="section-title">From earlier</h2>
          <p className="mb-1 text-sm text-muted">Tick off what happened (it&apos;s logged on its day) or skip it.</p>
          <ul className="list-card">
            {stale.map((v) => (
              <PlanItem key={v.id} plan={v} />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="plan-list-title">
        <h2 id="plan-list-title" className="section-title mb-1">The plan</h2>
        {views.length === 0 ? (
          <p className="py-2 text-muted">Nothing planned for {isToday ? "today" : "this day"} yet.</p>
        ) : (
          <ul className="list-card">
            {views.map((v) => (
              <PlanItem key={v.id} plan={v} readOnly={closed} />
            ))}
          </ul>
        )}
      </section>

      {!closed && (
        <section className="card" aria-label="Add to the plan" data-tour="plan-add">
          <PlanForm cycleId={cycle.id} date={day} envelopes={envelopes} quick={quick} />
        </section>
      )}

      {(after.length > 0 || unplannedHeld > 0) && (
        <section aria-labelledby="after-title">
          <h2 id="after-title" className="section-title">Held for your plans</h2>
          <p className="mb-1 text-sm text-muted">From today on. Envelopes show what&apos;s free after these.</p>
          <ul>
            {after.map((e) => (
              <li key={e.id} className="row justify-between text-sm">
                <span>{e.name}</span>
                <span className="text-right">
                  <Money cents={e.remaining} className="text-muted" /> <span aria-hidden>→</span><span className="sr-only">then</span>{" "}
                  <Money cents={e.after} signed className="font-semibold" />
                </span>
              </li>
            ))}
            {unplannedHeld > 0 && (
              <li className="row justify-between text-sm">
                <span>Unplanned</span>
                <Money cents={unplannedHeld} className="font-semibold" />
              </li>
            )}
          </ul>
        </section>
      )}
    </div>
  );
}

