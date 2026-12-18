import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type CycleBounds, generateCycleItems, newCycleBounds, plannedTotal, proposeCycleForToday } from "./cycles";
import { asRecurringItems, getCycleCovering, getReadyToAllocate, getRecurring, getSettings } from "./data";
import type { ISODate } from "./dates";
import type { CycleRow } from "./types";

type DB = SupabaseClient;

export type CreateResult =
  | { ok: true; cycleId: string; bounds: CycleBounds; planned: number; funded: number }
  | { ok: false; reason: "covered" | "failed" };

/**
 * Create the cycle that starts on `start` from the recurring items, in one
 * transaction, with an empty pocket. With `fund`, its plan is then paid for
 * from Ready to allocate, as far as that goes; what's still missing shows as
 * "not funded". The pocket used to start at the planned total, which
 * assumed money nobody had recorded and counted it twice against the bank.
 */
export async function createCycleStarting(supabase: DB, start: ISODate, { fund = true }: { fund?: boolean } = {}): Promise<CreateResult> {
  const [settings, recurring, existing] = await Promise.all([
    getSettings(supabase),
    getRecurring(supabase),
    supabase.from("cycles").select("start_date, end_date"),
  ]);
  if (existing.error) return { ok: false, reason: "failed" };
  const bounds = newCycleBounds(start, settings.cycle_start_day, existing.data);
  if (!bounds) return { ok: false, reason: "covered" };

  const items = generateCycleItems(asRecurringItems(recurring), bounds.start_date, bounds.end_date);
  const { data, error } = await supabase.rpc("create_cycle", {
    p_name: bounds.name,
    p_start: bounds.start_date,
    p_end: bounds.end_date,
    p_pocket: 0,
    p_items: items,
  });
  if (error) return { ok: false, reason: error.code === "23505" || error.code === "23P01" ? "covered" : "failed" };
  const cycleId = data as string;
  const planned = plannedTotal(items);
  const funded = fund ? await fundFromReady(supabase, cycleId, planned, bounds.start_date, bounds.name) : 0;
  return { ok: true, cycleId, bounds, planned, funded };
}

/** Move up to `planned` from Ready to allocate into a new cycle's pocket. Returns what was moved. */
async function fundFromReady(supabase: DB, cycleId: string, planned: number, date: ISODate, name: string): Promise<number> {
  if (planned <= 0) return 0;
  const ready = await getReadyToAllocate(supabase);
  const amount = Math.min(planned, Math.max(0, ready));
  if (amount <= 0) return 0;
  const { error } = await supabase.rpc("allocate", {
    p_date: date,
    p_note: `Plan for ${name}`,
    p_rows: [{ cycle_id: cycleId, amount_cents: amount }],
  });
  // The cycle exists either way; if this failed its plan just shows as not funded.
  return error ? 0 : amount;
}

/**
 * The cycle covering today, starting it automatically when its day has come
 * and none exists yet. Opening the app twice (or on two devices) at once is
 * safe: the database refuses a second cycle for the same dates, and we then
 * read the one that was created.
 */
export async function ensureCurrentCycle(supabase: DB, today: ISODate): Promise<CycleRow | null> {
  const covering = await getCycleCovering(supabase, today);
  if (covering) return covering;

  const [settings, recurring, existing] = await Promise.all([
    getSettings(supabase),
    getRecurring(supabase),
    supabase.from("cycles").select("start_date, end_date"),
  ]);
  if (existing.error || !recurring.some((r) => r.active)) return null;
  const proposal = proposeCycleForToday(today, settings.cycle_start_day, existing.data);
  if (!proposal) return null;

  await createCycleStarting(supabase, proposal.start_date);
  return getCycleCovering(supabase, today, true);
}
