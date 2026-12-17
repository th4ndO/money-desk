import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cycleBounds } from "./cycles";
import { getCycleBundle, getCycleCovering, getRecurring, getSettings, getWorkingCycle } from "./data";
import { type ISODate, addDays, daysInclusive } from "./dates";
import { NEXT_CYCLE_WITHIN, isPersonalEnvelope, type SplitInput } from "./split";
import { summariseCycle } from "./summary";
import type { CycleRow } from "./types";
import { emergencyPots, monthlyEssentials } from "./where-to-save";

export interface SplitContext {
  cycle: CycleRow | null;
  plan: Omit<SplitInput, "amount" | "mode" | "setAsideTax">;
  /** Already planned for personal spending and still unspent. */
  personalLeft: number;
  /** The envelope personal money goes into when applying. */
  personalEnvelope: { id: string; name: string } | null;
  reserves: { id: string; name: string; balance_cents: number; spendable: boolean }[];
  /** The cycle after the one in use, when its essentials count as needs. */
  next: { id: string | null; name: string; needs: number } | null;
}

/** What the Save & spend split needs from the cycle in use and the reserves. */
export async function getSplitContext(supabase: SupabaseClient, today: ISODate): Promise<SplitContext> {
  const [cycle, reservesRes, recurring] = await Promise.all([
    getWorkingCycle(supabase, today),
    supabase.from("reserves").select("id, name, balance_cents, spendable").order("sort_order").order("created_at"),
    getRecurring(supabase),
  ]);
  if (reservesRes.error) throw reservesRes.error;
  const reserves = (reservesRes.data ?? []) as SplitContext["reserves"];
  // Only money you can reach at once counts as the emergency fund.
  const emergencyFund = emergencyPots(reserves).reduce((s, r) => s + r.balance_cents, 0);
  // A normal month from Recurring, not what's left of this cycle: near the
  // end of a cycle that would make savings look like many months.
  const usualMonth = monthlyEssentials(recurring, today);
  const bundle = cycle ? await getCycleBundle(supabase, cycle.id) : null;
  if (!cycle || !bundle) {
    return {
      cycle: null,
      plan: { billsDue: 0, essentialsLeft: 0, planGap: 0, emergencyFund, monthlyEssentials: usualMonth, daysLeft: 30, nextNeeds: 0, nextDays: 0 },
      personalLeft: 0,
      personalEnvelope: null,
      reserves,
      next: null,
    };
  }
  const s = summariseCycle(bundle.cycle, bundle.items, bundle.transactions, today);
  const needsEnvelopes = s.envelopes.filter((e) => !isPersonalEnvelope(e.name));
  const personal = s.envelopes.filter((e) => isPersonalEnvelope(e.name));
  const bills = bundle.items.filter((i) => i.kind === "bill").reduce((t, i) => t + i.planned_cents, 0);
  const next = s.daysLeft <= NEXT_CYCLE_WITHIN ? await nextCycleNeeds(supabase, cycle, usualMonth) : null;
  const named = personal.find((e) => /personal/i.test(e.name)) ?? personal.find((e) => !/free money/i.test(e.name));
  return {
    cycle,
    plan: {
      billsDue: s.billsDue,
      essentialsLeft: needsEnvelopes.reduce((t, e) => t + Math.max(0, e.remaining), 0),
      planGap: Math.max(0, s.planned - s.pocket),
      emergencyFund,
      monthlyEssentials: usualMonth > 0 ? usualMonth : bills + needsEnvelopes.reduce((t, e) => t + e.planned, 0),
      daysLeft: s.daysLeft,
      nextNeeds: next?.needs ?? 0,
      nextDays: next?.days ?? 0,
    },
    personalLeft: personal.reduce((t, e) => t + Math.max(0, e.remaining), 0),
    personalEnvelope: named ? { id: named.id, name: named.name } : null,
    reserves,
    next: next && next.needs > 0 ? { id: next.id, name: next.name, needs: next.needs } : null,
  };
}

/**
 * What the next cycle still needs for essentials: its bills and needs
 * envelopes less what's already in its pocket, or a usual month from
 * Recurring if it hasn't been started yet.
 */
async function nextCycleNeeds(supabase: SupabaseClient, cycle: CycleRow, usualMonth: number) {
  const start = addDays(cycle.end_date, 1);
  const [settings, existing] = await Promise.all([getSettings(supabase), getCycleCovering(supabase, start)]);
  const bounds = cycleBounds(start, settings.cycle_start_day);
  if (!existing || existing.start_date !== start) {
    return { id: null, name: bounds.name, needs: usualMonth, days: daysInclusive(bounds.start_date, bounds.end_date) };
  }
  const bundle = await getCycleBundle(supabase, existing.id);
  const planned = (bundle?.items ?? [])
    .filter((i) => i.kind === "bill" || (i.kind === "envelope" && !isPersonalEnvelope(i.name)))
    .reduce((t, i) => t + i.planned_cents, 0);
  return {
    id: existing.id,
    name: existing.name,
    needs: Math.max(0, planned - existing.pocket_cents),
    days: daysInclusive(existing.start_date, existing.end_date),
  };
}
