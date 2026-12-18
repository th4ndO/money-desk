"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  type ActionResult,
  NETWORK_FAIL,
  fail,
  ok,
  parseForm,
  zDate,
  zId,
  zMoney,
  zOptionalDate,
  zOptionalText,
  zPositiveMoney,
} from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { createCycleStarting } from "@/lib/cycle-start";
import { cycleIsOpen, getCycleBundle, getWorkingCycle, leftoverSource } from "@/lib/data";
import { summariseCycle } from "@/lib/summary";
import { formatDate, todayJHB } from "@/lib/dates";
import { CATEGORY_KEYS } from "@/lib/categories";
import { formatZAR } from "@/lib/money";

const CLOSED = "This cycle is closed. Reopen it to make changes.";

async function openOrFail(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], cycleId: string) {
  const open = await cycleIsOpen(supabase, cycleId);
  if (open === null) return fail("That cycle no longer exists. Refresh the page.");
  if (!open) return fail(CLOSED);
  return null;
}

/* Start a cycle ----------------------------------------------------------- */

export async function startCycle(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ start_date: zDate, go: z.string().optional() }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();

  const result = await createCycleStarting(supabase, parsed.data.start_date);
  if (!result.ok) return fail(result.reason === "covered" ? "A cycle already covers those dates." : NETWORK_FAIL);

  if (parsed.data.go === "detail") redirect(`/cycles/${result.cycleId}`);
  refresh();
  return ok(
    result.funded > 0
      ? `Started ${result.bounds.name} and funded ${formatZAR(result.funded)} of its plan`
      : `Started ${result.bounds.name}`,
  );
}

/* Bills ------------------------------------------------------------------- */

export async function setPaid(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ id: zId, paid: z.enum(["true", "false"]) }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();

  const { data: item } = await supabase
    .from("cycle_items")
    .select("id, cycle_id, name, kind, planned_cents, actual_cents")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!item || item.kind === "envelope") return fail("That item can't be ticked. Refresh the page.");
  const closed = await openOrFail(supabase, item.cycle_id);
  if (closed) return closed;

  const paid = parsed.data.paid === "true";
  const { error } = await supabase
    .from("cycle_items")
    .update(
      paid
        ? { paid: true, paid_on: todayJHB(), actual_cents: item.actual_cents ?? item.planned_cents }
        : { paid: false, paid_on: null, actual_cents: null },
    )
    .eq("id", item.id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok(paid ? `${item.name} paid` : `${item.name} marked not paid`);
}

/** Tick several bills at once (the overdue ones on Today), dated the day each was due. */
export async function markBillsPaid(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(
    z.object({
      cycle_id: zId,
      ids: z.string().transform((s) => s.split(",").filter(Boolean)).pipe(z.array(zId).min(1).max(100)),
    }),
    fd,
  );
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const closed = await openOrFail(supabase, parsed.data.cycle_id);
  if (closed) return closed;
  const { data: items } = await supabase
    .from("cycle_items")
    .select("id, kind, paid, due_date, planned_cents, actual_cents")
    .eq("cycle_id", parsed.data.cycle_id)
    .in("id", parsed.data.ids);
  const toTick = (items ?? []).filter((i) => i.kind !== "envelope" && !i.paid);
  if (toTick.length === 0) return fail("Those are already ticked. Refresh the page.");
  const today = todayJHB();
  const results = await Promise.all(
    toTick.map((i) =>
      supabase
        .from("cycle_items")
        .update({ paid: true, paid_on: i.due_date && i.due_date < today ? i.due_date : today, actual_cents: i.actual_cents ?? i.planned_cents })
        .eq("id", i.id),
    ),
  );
  refresh();
  if (results.some((r) => r.error)) return fail(NETWORK_FAIL);
  return ok(toTick.length === 1 ? "Ticked off" : `Ticked off ${toTick.length} bills`);
}

export async function updateItem(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(
    z.object({
      id: zId,
      name: z.string().trim().min(1, "Give it a name.").max(100),
      planned: zMoney,
      actual: z.string().optional(),
      due_date: zOptionalDate.optional(),
    }),
    fd,
  );
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();

  const { data: item } = await supabase.from("cycle_items").select("id, cycle_id, kind, paid").eq("id", parsed.data.id).maybeSingle();
  if (!item) return fail("That item no longer exists. Refresh the page.");
  const closed = await openOrFail(supabase, item.cycle_id);
  if (closed) return closed;

  const update: Record<string, unknown> = { name: parsed.data.name, planned_cents: parsed.data.planned };
  if (item.kind !== "envelope" && parsed.data.due_date !== undefined) update.due_date = parsed.data.due_date;
  if (item.paid && parsed.data.actual !== undefined) {
    const actual = zMoney.safeParse(parsed.data.actual);
    if (!actual.success) return fail("Enter the amount actually paid, like 229 or 113.21.");
    update.actual_cents = actual.data;
  }
  const { error } = await supabase.from("cycle_items").update(update).eq("id", item.id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok(`Saved ${parsed.data.name}`);
}

export async function addOneOff(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(
    z.object({
      cycle_id: zId,
      name: z.string().trim().min(1, "Give it a name.").max(100),
      kind: z.enum(["bill", "envelope", "saving"]),
      amount: zMoney,
      due_date: zOptionalDate,
    }),
    fd,
  );
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const closed = await openOrFail(supabase, parsed.data.cycle_id);
  if (closed) return closed;

  const { data: cycle } = await supabase.from("cycles").select("start_date, end_date").eq("id", parsed.data.cycle_id).single();
  const due = parsed.data.kind === "envelope" ? null : parsed.data.due_date;
  if (due && cycle && (due < cycle.start_date || due > cycle.end_date)) {
    return fail(`The due date must be between ${formatDate(cycle.start_date)} and ${formatDate(cycle.end_date)}.`);
  }

  const { error } = await supabase.from("cycle_items").insert({
    cycle_id: parsed.data.cycle_id,
    name: parsed.data.name,
    kind: parsed.data.kind,
    planned_cents: parsed.data.amount,
    due_date: due,
    sort_order: 1000,
  });
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok(`Added ${parsed.data.name} to this cycle`);
}

export async function deleteItem(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ id: zId }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const { data: item } = await supabase.from("cycle_items").select("id, cycle_id, name").eq("id", parsed.data.id).maybeSingle();
  if (!item) return fail("That item no longer exists. Refresh the page.");
  const closed = await openOrFail(supabase, item.cycle_id);
  if (closed) return closed;
  const { error } = await supabase.from("cycle_items").delete().eq("id", item.id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok(`Removed ${item.name} from this cycle`);
}

/* Spending ---------------------------------------------------------------- */

const spendSchema = z.object({
  cycle_id: zId,
  cycle_item_id: z.string().transform((s) => (s === "" ? null : s)).pipe(zId.nullable()),
  amount: zPositiveMoney,
  date: zOptionalDate,
  note: zOptionalText(200),
  kind: z.enum(["spend", "lend", "refund"]).optional().default("spend"),
  counterparty: zOptionalText(100),
  repays_id: z.string().optional().transform((s) => (s ? s : null)).pipe(zId.nullable()),
  // Empty means "auto": worked out from the note and envelope when read.
  category: z.string().optional().transform((s) => (s ? s : null)).pipe(z.enum(CATEGORY_KEYS).nullable()),
});

type Supa = Awaited<ReturnType<typeof requireUser>>["supabase"];

async function checkSpend(
  supabase: Supa,
  data: z.infer<typeof spendSchema>,
): Promise<{ error: ActionResult } | { date: string; envelope: string }> {
  const { data: cycle } = await supabase
    .from("cycles")
    .select("start_date, end_date, closed_at")
    .eq("id", data.cycle_id)
    .maybeSingle();
  if (!cycle) return { error: fail("That cycle no longer exists. Refresh the page.") };
  if (cycle.closed_at) return { error: fail(CLOSED) };

  const today = todayJHB();
  const date = data.date ?? (today > cycle.end_date ? cycle.end_date : today < cycle.start_date ? cycle.start_date : today);
  if (date < cycle.start_date || date > cycle.end_date) {
    return { error: fail(`Pick a date between ${formatDate(cycle.start_date)} and ${formatDate(cycle.end_date)}.`) };
  }

  let envelope = "unplanned";
  if (data.cycle_item_id) {
    const { data: item } = await supabase
      .from("cycle_items")
      .select("name, kind, cycle_id")
      .eq("id", data.cycle_item_id)
      .maybeSingle();
    if (!item || item.kind !== "envelope" || item.cycle_id !== data.cycle_id) {
      return { error: fail("Pick an envelope from this cycle.") };
    }
    envelope = item.name;
  }
  return { date, envelope };
}

/** What a loan still has outstanding, excluding one repayment being edited. */
async function loanOutstanding(supabase: Supa, loanId: string, exceptRepayment?: string) {
  const [{ data: loan }, { data: repayments }] = await Promise.all([
    supabase.from("transactions").select("id, kind, amount_cents, counterparty").eq("id", loanId).maybeSingle(),
    supabase.from("transactions").select("id, amount_cents").eq("repays_id", loanId),
  ]);
  if (!loan || loan.kind !== "lend") return null;
  const repaid = (repayments ?? []).filter((r) => r.id !== exceptRepayment).reduce((t, r) => t + r.amount_cents, 0);
  return { counterparty: loan.counterparty as string, outstanding: loan.amount_cents - repaid };
}

/** Rules that depend on the kind of entry. Returns the counterparty to store. */
async function checkKind(
  supabase: Supa,
  data: z.infer<typeof spendSchema>,
  editingId?: string,
): Promise<{ error: ActionResult } | { counterparty: string | null }> {
  if (data.kind === "lend") {
    if (!data.counterparty) return { error: fail("Say who you lent it to.") };
    return { counterparty: data.counterparty };
  }
  if (data.kind === "refund" && data.repays_id) {
    const loan = await loanOutstanding(supabase, data.repays_id, editingId);
    if (!loan) return { error: fail("That loan no longer exists. Refresh the page.") };
    if (data.amount > loan.outstanding) {
      return { error: fail(`${loan.counterparty} only owes ${formatZAR(Math.max(0, loan.outstanding))} on that loan.`) };
    }
    return { counterparty: data.counterparty ?? loan.counterparty };
  }
  return { counterparty: data.kind === "spend" ? null : data.counterparty };
}

function entryMessage(kind: string, amount: number, envelope: string, who: string | null) {
  if (kind === "lend") return `Lent ${formatZAR(amount)} to ${who} from ${envelope}`;
  if (kind === "refund") return `Got ${formatZAR(amount)} back${who ? ` from ${who}` : ""} into ${envelope}`;
  return `Logged ${formatZAR(amount)} to ${envelope}`;
}

export async function logSpending(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(spendSchema, fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const check = await checkSpend(supabase, parsed.data);
  if ("error" in check) return check.error;
  const kindCheck = await checkKind(supabase, parsed.data);
  if ("error" in kindCheck) return kindCheck.error;

  const { data: saved, error } = await supabase
    .from("transactions")
    .insert({
      cycle_id: parsed.data.cycle_id,
      cycle_item_id: parsed.data.cycle_item_id,
      amount_cents: parsed.data.amount,
      date: check.date,
      note: parsed.data.note,
      kind: parsed.data.kind,
      counterparty: kindCheck.counterparty,
      repays_id: parsed.data.kind === "refund" ? parsed.data.repays_id : null,
      category: parsed.data.kind === "spend" ? parsed.data.category : null,
    })
    .select("id")
    .single();
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return { ...ok(entryMessage(parsed.data.kind, parsed.data.amount, check.envelope, kindCheck.counterparty)), undoId: saved.id as string };
}

export async function updateTransaction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(spendSchema.extend({ id: zId }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const check = await checkSpend(supabase, parsed.data);
  if ("error" in check) return check.error;

  // The kind and loan link stay as they were; only the details change.
  const { data: existing } = await supabase
    .from("transactions")
    .select("kind, repays_id")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!existing) return fail("That entry no longer exists. Refresh the page.");
  const data = { ...parsed.data, kind: existing.kind, repays_id: existing.repays_id };
  const kindCheck = await checkKind(supabase, data, parsed.data.id);
  if ("error" in kindCheck) return kindCheck.error;
  if (existing.kind === "lend") {
    const { data: repayments } = await supabase.from("transactions").select("amount_cents").eq("repays_id", parsed.data.id);
    const repaid = (repayments ?? []).reduce((t, r) => t + r.amount_cents, 0);
    if (parsed.data.amount < repaid) return fail(`${formatZAR(repaid)} of this loan is already paid back; the loan can't be less.`);
  }

  const { error } = await supabase
    .from("transactions")
    .update({
      cycle_item_id: parsed.data.cycle_item_id,
      amount_cents: parsed.data.amount,
      date: check.date,
      note: parsed.data.note,
      counterparty: kindCheck.counterparty,
      category: existing.kind === "spend" ? parsed.data.category : null,
    })
    .eq("id", parsed.data.id)
    .eq("cycle_id", parsed.data.cycle_id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok("Saved");
}

/**
 * Someone paid back a loan. The money goes into the cycle you're in now:
 * the same envelope if the loan was made this cycle, otherwise the envelope
 * with the same name, otherwise unplanned.
 */
export async function markRepaid(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ loan_id: zId, amount: z.string().optional() }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();

  const [loan, { data: loanRow }] = await Promise.all([
    loanOutstanding(supabase, parsed.data.loan_id),
    supabase.from("transactions").select("cycle_id, cycle_item_id, cycle_items(name)").eq("id", parsed.data.loan_id).maybeSingle(),
  ]);
  if (!loan || !loanRow) return fail("That loan no longer exists. Refresh the page.");
  if (loan.outstanding <= 0) return fail(`${loan.counterparty} has already paid it all back.`);

  let amount = loan.outstanding;
  if (parsed.data.amount && parsed.data.amount.trim() !== "") {
    const a = zPositiveMoney.safeParse(parsed.data.amount);
    if (!a.success) return fail("Enter the amount paid back, like 300.");
    if (a.data > loan.outstanding) return fail(`${loan.counterparty} only owes ${formatZAR(loan.outstanding)}.`);
    amount = a.data;
  }

  const target = await getWorkingCycle(supabase, todayJHB());
  if (!target) return fail("There's no open cycle to put the money into. Start one first.");

  let itemId: string | null = null;
  let envelope = "unplanned";
  const loanEnvelope = (loanRow.cycle_items as unknown as { name: string } | null)?.name ?? null;
  if (loanRow.cycle_id === target.id) {
    itemId = loanRow.cycle_item_id;
    envelope = loanEnvelope ?? "unplanned";
  } else if (loanEnvelope) {
    const { data: same } = await supabase
      .from("cycle_items")
      .select("id, name")
      .eq("cycle_id", target.id)
      .eq("kind", "envelope")
      .eq("name", loanEnvelope)
      .maybeSingle();
    if (same) {
      itemId = same.id;
      envelope = same.name;
    }
  }

  const today = todayJHB();
  const date = today < target.start_date ? target.start_date : today > target.end_date ? target.end_date : today;
  const { error } = await supabase.from("transactions").insert({
    cycle_id: target.id,
    cycle_item_id: itemId,
    amount_cents: amount,
    date,
    kind: "refund",
    counterparty: loan.counterparty,
    repays_id: parsed.data.loan_id,
    note: amount < loan.outstanding ? "Part payment" : null,
  });
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok(`${loan.counterparty} paid back ${formatZAR(amount)}. It's back in ${envelope} (${target.name}).`);
}

export async function deleteTransaction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ id: zId }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const { data: tx } = await supabase.from("transactions").select("id, cycle_id, amount_cents").eq("id", parsed.data.id).maybeSingle();
  if (!tx) return fail("That entry no longer exists. Refresh the page.");
  const closed = await openOrFail(supabase, tx.cycle_id);
  if (closed) return closed;
  const { error } = await supabase.from("transactions").delete().eq("id", tx.id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok(`Deleted ${formatZAR(tx.amount_cents)} entry`);
}

/* The cycle itself -------------------------------------------------------- */

export async function updateCycle(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ id: zId, pocket: zMoney, notes: zOptionalText(2000) }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const closed = await openOrFail(supabase, parsed.data.id);
  if (closed) return closed;
  const { error } = await supabase
    .from("cycles")
    .update({ pocket_cents: parsed.data.pocket, notes: parsed.data.notes })
    .eq("id", parsed.data.id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok(`Pocket set to ${formatZAR(parsed.data.pocket)}`);
}

export async function closeCycle(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ id: zId }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const { error } = await supabase.from("cycles").update({ closed_at: new Date().toISOString() }).eq("id", parsed.data.id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok("Cycle closed");
}

export async function reopenCycle(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ id: zId }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const { error } = await supabase.from("cycles").update({ closed_at: null }).eq("id", parsed.data.id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok("Cycle reopened");
}

export async function deleteCycle(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ id: zId }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const closed = await openOrFail(supabase, parsed.data.id);
  if (closed) return closed;
  const { error } = await supabase.from("cycles").delete().eq("id", parsed.data.id);
  if (error) return fail(NETWORK_FAIL);
  redirect("/cycles");
}

/**
 * Move what was left in a finished cycle's pocket into Ready to allocate,
 * once. It's recorded as an income line named after the cycle, so it shows
 * in History and can be deleted there if it was a mistake.
 */
export async function carryOverLeftover(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(z.object({ cycle_id: zId }), fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const bundle = await getCycleBundle(supabase, parsed.data.cycle_id);
  if (!bundle) return fail("That cycle no longer exists. Refresh the page.");
  const today = todayJHB();
  if (today <= bundle.cycle.end_date) return fail(`${bundle.cycle.name} hasn't ended yet.`);

  const left = summariseCycle(bundle.cycle, bundle.items, bundle.transactions, today).left;
  if (left <= 0) return fail(`Nothing was left over from ${bundle.cycle.name}.`);

  const source = leftoverSource(bundle.cycle.name);
  const { count } = await supabase.from("income").select("id", { count: "exact", head: true }).eq("source", source);
  if ((count ?? 0) > 0) return fail(`${bundle.cycle.name}'s leftover was already carried over.`);

  const { error } = await supabase
    .from("income")
    .insert({ amount_cents: left, date: today, source, notes: "Carried over from the previous cycle" });
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok(`${formatZAR(left)} from ${bundle.cycle.name} is now ready to allocate`);
}
