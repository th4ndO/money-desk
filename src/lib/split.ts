import type { Cents } from "./money";

/**
 * "Save & spend": how to split an amount of money, worked out from your own
 * plan. The rules come from widely used guidance, adapted to someone paid
 * per cycle with income that can be irregular:
 *
 *  1. Needs first. What your plan already commits (bills still to pay and
 *     everyday envelopes) is kept aside before anything else.
 *  2. Pay yourself first. Of what's left, savings come before personal
 *     spending. The 50/30/20 rule (Warren & Tyagi, "All Your Worth", 2005)
 *     gives wants 30 and savings 20 of every 100: savings are 2 of every 5
 *     rand once needs are met, i.e. 40%.
 *  3. Emergency fund before anything else. Until it covers one month of
 *     essentials, half of the free money goes to it. The target is 3–6
 *     months of essentials; six for variable earnings (Sanlam, 2026).
 *  4. Freelance income is taxed. Above the SARS threshold (R99 000 a year
 *     for under-65s, 2026/27) the lowest bracket is 18%, so setting 18% aside
 *     is a cautious amount while taxable income is under R245 100.
 */

export type SplitMode = "have" | "received";

export interface SplitInput {
  amount: Cents;
  /** "have": the balance in the bank right now. "received": money that just came in. */
  mode: SplitMode;
  /** Unpaid bills and savings items left in the cycle in use. */
  billsDue: Cents;
  /** What's left in the cycle's everyday (non-personal) envelopes. */
  essentialsLeft: Cents;
  /** The cycle's plan that isn't funded yet (plan minus pocket, never below 0). */
  planGap: Cents;
  /** Reserve balances. */
  emergencyFund: Cents;
  /** One month of essentials: bills plus everyday envelopes, savings items left out. */
  monthlyEssentials: Cents;
  daysLeft: number;
  /** Set money aside for tax (freelance income only). */
  setAsideTax: boolean;
}

export const TAX_RATE = 0.18;
export const TARGET_MONTHS = 6;

export interface SplitResult {
  tax: Cents;
  needs: Cents;
  /** Needs the amount couldn't cover. */
  shortfall: Cents;
  save: Cents;
  personal: Cents;
  personalPerDay: Cents;
  /** Share of the money left after needs that goes to savings. */
  saveShare: number;
  fundMonths: number;
  stage: "short" | "starter" | "building" | "full";
}

export function splitMoney(i: SplitInput): SplitResult {
  const tax = i.mode === "received" && i.setAsideTax ? Math.round(i.amount * TAX_RATE) : 0;
  const afterTax = i.amount - tax;
  // Received money funds what the plan is still missing; money already in the
  // bank has to cover what's still to be paid or spent this cycle.
  const needed = i.mode === "received" ? i.planGap : i.billsDue + i.essentialsLeft;
  const needs = Math.min(afterTax, Math.max(0, needed));
  const shortfall = Math.max(0, needed - afterTax);
  const free = afterTax - needs;

  const fundMonths = i.monthlyEssentials > 0 ? i.emergencyFund / i.monthlyEssentials : 0;
  const stage: SplitResult["stage"] = shortfall > 0 ? "short" : fundMonths < 1 ? "starter" : fundMonths < TARGET_MONTHS ? "building" : "full";
  const saveShare = stage === "starter" ? 0.5 : 0.4;
  const save = Math.round(free * saveShare);
  const personal = free - save;
  return {
    tax,
    needs,
    shortfall,
    save,
    personal,
    personalPerDay: i.daysLeft > 0 ? Math.floor(personal / i.daysLeft) : personal,
    saveShare,
    fundMonths,
    stage,
  };
}

/** Envelopes that are "wants" rather than needs, by name. */
export function isPersonalEnvelope(name: string): boolean {
  return /\b(personal|fun|entertainment|eating out|treats?|spending money|free money|wants?|leisure|pocket money)\b/i.test(name);
}
