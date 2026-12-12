import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getCycleBundle, getWorkingCycle } from "./data";
import type { ISODate } from "./dates";
import { isPersonalEnvelope, type SplitInput } from "./split";
import { summariseCycle } from "./summary";
import type { CycleRow } from "./types";

export interface SplitContext {
  cycle: CycleRow | null;
  plan: Omit<SplitInput, "amount" | "mode" | "setAsideTax">;
  /** Already planned for personal spending and still unspent. */
  personalLeft: number;
  /** The envelope personal money goes into when applying. */
  personalEnvelope: { id: string; name: string } | null;
  reserves: { id: string; name: string; balance_cents: number }[];
}

/** What the Save & spend split needs from the cycle in use and the reserves. */
export async function getSplitContext(supabase: SupabaseClient, today: ISODate): Promise<SplitContext> {
  const [cycle, reservesRes] = await Promise.all([
    getWorkingCycle(supabase, today),
    supabase.from("reserves").select("id, name, balance_cents").order("sort_order").order("created_at"),
  ]);
  if (reservesRes.error) throw reservesRes.error;
  const reserves = (reservesRes.data ?? []) as SplitContext["reserves"];
  const emergencyFund = reserves.reduce((s, r) => s + r.balance_cents, 0);
  const bundle = cycle ? await getCycleBundle(supabase, cycle.id) : null;
  if (!cycle || !bundle) {
    return {
      cycle: null,
      plan: { billsDue: 0, essentialsLeft: 0, planGap: 0, emergencyFund, monthlyEssentials: 0, daysLeft: 30 },
      personalLeft: 0,
      personalEnvelope: null,
      reserves,
    };
  }
  const s = summariseCycle(bundle.cycle, bundle.items, bundle.transactions, today);
  const needsEnvelopes = s.envelopes.filter((e) => !isPersonalEnvelope(e.name));
  const personal = s.envelopes.filter((e) => isPersonalEnvelope(e.name));
  const bills = bundle.items.filter((i) => i.kind === "bill").reduce((t, i) => t + i.planned_cents, 0);
  const named = personal.find((e) => /personal/i.test(e.name)) ?? personal.find((e) => !/free money/i.test(e.name));
  return {
    cycle,
    plan: {
      billsDue: s.billsDue,
      essentialsLeft: needsEnvelopes.reduce((t, e) => t + Math.max(0, e.remaining), 0),
      planGap: Math.max(0, s.planned - s.pocket),
      emergencyFund,
      monthlyEssentials: bills + needsEnvelopes.reduce((t, e) => t + e.planned, 0),
      daysLeft: s.daysLeft,
    },
    personalLeft: personal.reduce((t, e) => t + Math.max(0, e.remaining), 0),
    personalEnvelope: named ? { id: named.id, name: named.name } : null,
    reserves,
  };
}
