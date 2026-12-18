"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { type ActionResult, NETWORK_FAIL, fail, ok, parseForm, zDate, zId, zPositiveMoney } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { CATEGORY_KEYS } from "@/lib/categories";
import { formatDate, todayJHB } from "@/lib/dates";
import { formatZAR } from "@/lib/money";

const planSchema = z.object({
  cycle_id: zId,
  date: zDate,
  title: z.string().trim().min(1, "Say what it's for.").max(100, "Keep it under 100 characters."),
  amount: zPositiveMoney,
  cycle_item_id: z.string().transform((s) => (s === "" ? null : s)).pipe(zId.nullable()),
  category: z.string().optional().transform((s) => (s ? s : null)).pipe(z.enum(CATEGORY_KEYS).nullable()),
});

/** Plan a spend for a day. Nothing moves until it's ticked off. */
export async function addPlan(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(planSchema, fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const d = parsed.data;

  const { data: cycle } = await supabase.from("cycles").select("start_date, end_date, closed_at").eq("id", d.cycle_id).maybeSingle();
  if (!cycle) return fail("That cycle no longer exists. Refresh the page.");
  if (cycle.closed_at) return fail("That cycle is closed. Reopen it first.");
  if (d.date < cycle.start_date || d.date > cycle.end_date) {
    return fail(`Pick a day between ${formatDate(cycle.start_date)} and ${formatDate(cycle.end_date)}.`);
  }
  if (d.date < todayJHB()) return fail("That day has passed. Log it on the Log page instead.");

  let envelope = "unplanned money";
  if (d.cycle_item_id) {
    const { data: item } = await supabase.from("cycle_items").select("name, kind, cycle_id").eq("id", d.cycle_item_id).maybeSingle();
    if (!item || item.kind !== "envelope" || item.cycle_id !== d.cycle_id) return fail("Pick an envelope from this cycle.");
    envelope = item.name;
  }

  const { count } = await supabase.from("day_plans").select("id", { count: "exact", head: true }).eq("date", d.date);
  const { error } = await supabase.from("day_plans").insert({
    cycle_id: d.cycle_id,
    cycle_item_id: d.cycle_item_id,
    date: d.date,
    title: d.title,
    amount_cents: d.amount,
    category: d.category,
    sort_order: count ?? 0,
  });
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok(`Planned ${formatZAR(d.amount)} from ${envelope}`);
}

const PLAN_ERRORS: Record<string, string> = {
  P0001: "Enter an amount above R0.",
  P0002: "That plan no longer exists. Refresh the page.",
  P0003: "That cycle is closed. Reopen it first.",
  P0004: "That's already logged.",
};

/** It happened: log it as spending (optionally a different amount). */
export async function completePlan(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(
    z.object({
      id: zId,
      // Blank means "what I planned".
      amount: z.string().optional().transform((s) => (s ?? "").trim()).pipe(z.union([z.literal(""), zPositiveMoney])),
    }),
    fd,
  );
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const { data: plan } = await supabase.from("day_plans").select("title, amount_cents").eq("id", parsed.data.id).maybeSingle();
  if (!plan) return fail(PLAN_ERRORS.P0002);
  const amount = typeof parsed.data.amount === "number" ? parsed.data.amount : plan.amount_cents;
  const { data: txId, error } = await supabase.rpc("complete_day_plan", { p_id: parsed.data.id, p_amount: amount, p_today: todayJHB() });
  if (error) return fail(PLAN_ERRORS[error.code ?? ""] ?? NETWORK_FAIL);
  refresh();
  return { ...ok(`Logged ${formatZAR(amount)} for ${plan.title}`), undoId: txId as string };
}

/** Not happening after all (or back on). */
export async function skipPlan(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ id: zId, skipped: z.enum(["true", "false"]) }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const skipped = parsed.data.skipped === "true";
  const { data, error } = await supabase
    .from("day_plans")
    .update({ skipped })
    .eq("id", parsed.data.id)
    .is("transaction_id", null)
    .select("title");
  if (error) return fail(NETWORK_FAIL);
  if (!data?.length) return fail("That plan is already logged or gone. Refresh the page.");
  refresh();
  return ok(skipped ? `Skipped ${data[0].title}` : `${data[0].title} is back on`);
}

/** Remove a plan. A logged entry it made stays logged. */
export async function deletePlan(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ id: zId }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const { error } = await supabase.from("day_plans").delete().eq("id", parsed.data.id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok("Plan removed");
}
