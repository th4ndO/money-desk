"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { type ActionResult, NETWORK_FAIL, fail, ok, parseForm, zCheckbox, zPositiveMoney } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { todayJHB } from "@/lib/dates";
import { formatZAR } from "@/lib/money";
import { splitMoney } from "@/lib/split";
import { getSplitContext } from "@/lib/split-data";

const applySchema = z.object({
  amount: zPositiveMoney,
  source: z.string().trim().min(1, "Say where it came from.").max(200),
  /** Where the emergency-fund part goes. */
  reserve: z.union([z.uuid(), z.literal("")]).optional(),
  /** Where the long-term savings part goes. */
  savings_reserve: z.union([z.uuid(), z.literal("")]).optional(),
  tax: zCheckbox,
});

/**
 * Record money that came in and give it the jobs the split suggests:
 * needs fund the cycle's plan (and the next one's near the end), savings go to the chosen reserve, personal
 * money to the Personal envelope. The split is worked out again here from
 * fresh figures, so a stale page can't allocate the wrong amounts. Anything
 * without a home (tax, or savings with no reserve picked) stays in Ready to
 * allocate.
 */
export async function applySplit(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(applySchema, fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const today = todayJHB();
  const ctx = await getSplitContext(supabase, today);
  if (!ctx.cycle) return fail("Start this cycle first, then split the money.");
  const { amount, source, reserve, savings_reserve: savingsReserve, tax } = parsed.data;
  for (const id of [reserve, savingsReserve]) {
    if (id && !ctx.reserves.some((r) => r.id === id)) return fail("That pot is gone. Refresh the page and pick again.");
  }
  const r = splitMoney({ ...ctx.plan, amount, mode: "received", setAsideTax: tax });

  const income = await supabase.from("income").insert({ amount_cents: amount, date: today, source, notes: "Split with Save & spend" });
  if (income.error) return fail(NETWORK_FAIL);

  const taxPot = ctx.reserves.find((p) => /\btax\b/i.test(p.name));
  const rows: { cycle_id?: string; reserve_id?: string; cycle_item_id?: string; amount_cents: number }[] = [];
  // Needs for the next cycle go to it if it's started; otherwise they wait in Ready to allocate.
  if (r.needs - r.nextNeeds > 0) rows.push({ cycle_id: ctx.cycle.id, amount_cents: r.needs - r.nextNeeds });
  if (r.nextNeeds > 0 && ctx.next?.id) rows.push({ cycle_id: ctx.next.id, amount_cents: r.nextNeeds });
  if (r.emergency > 0 && reserve) rows.push({ reserve_id: reserve, amount_cents: r.emergency });
  if (r.longTerm > 0 && savingsReserve) rows.push({ reserve_id: savingsReserve, amount_cents: r.longTerm });
  if (r.personal > 0 && ctx.personalEnvelope) rows.push({ cycle_item_id: ctx.personalEnvelope.id, amount_cents: r.personal });
  if (r.tax > 0 && taxPot) rows.push({ reserve_id: taxPot.id, amount_cents: r.tax });

  if (rows.length > 0) {
    const { error } = await supabase.rpc("allocate", { p_date: today, p_note: "Save & spend", p_rows: rows });
    if (error) {
      refresh();
      return fail(`${formatZAR(amount)} was recorded, but couldn't be split. Allocate it from Ready to allocate.`);
    }
  }
  refresh();
  const placed = rows.reduce((t, x) => t + x.amount_cents, 0);
  const left = amount - placed;
  return ok(
    left > 0
      ? `Recorded ${formatZAR(amount)} and split it. ${formatZAR(left)} is waiting in Ready to allocate.`
      : `Recorded ${formatZAR(amount)} and split it`,
  );
}
