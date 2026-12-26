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
 *  3. Emergency fund first. Until it covers one month of essentials, half
 *     of the free money is saved, two-thirds of that into the emergency
 *     fund and the rest into long-term savings; half each up to six months,
 *     then all long-term. The target is 3–6 months of essentials; six for
 *     variable earnings (Sanlam, 2026). The emergency fund is the money you
 *     can reach at once (spendable pots), not investments.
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
  /** The emergency fund: spendable reserves (all reserves if none is marked spendable). */
  emergencyFund: Cents;
  /** One month of essentials: bills plus everyday envelopes, savings items left out. */
  monthlyEssentials: Cents;
  daysLeft: number;
  /**
   * Essentials of the next cycle not yet funded, counted only when the cycle
   * in use ends within NEXT_CYCLE_WITHIN days (otherwise 0). Without it, money
   * in the bank a few days before the next cycle starts looks free to spend.
   */
  nextNeeds: Cents;
  /** Days in that next cycle (0 when nextNeeds isn't counted). */
  nextDays: number;
  /** Set money aside for tax (freelance income only). */
  setAsideTax: boolean;
}

export const TAX_RATE = 0.18;
export const TARGET_MONTHS = 6;
/** Of what's saved, the share for the emergency fund while it covers under one month… */
export const EMERGENCY_SHARE_STARTER = 2 / 3;
/** …and while it covers one to TARGET_MONTHS months. After that it's all long-term. */
export const EMERGENCY_SHARE_BUILDING = 1 / 2;
/** Within this many days of a cycle's end, the next cycle's essentials count as needs. */
export const NEXT_CYCLE_WITHIN = 7;

export interface SplitResult {
  tax: Cents;
  needs: Cents;
  /** The part of needs that is for the next cycle. */
  nextNeeds: Cents;
  /** Needs the amount couldn't cover. */
  shortfall: Cents;
  /** All saving: emergency + longTerm. */
  save: Cents;
  /** The part of save for the emergency fund. */
  emergency: Cents;
  /** The part of save for long-term savings (TFSA, unit trusts, debt, RA). */
  longTerm: Cents;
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
  const thisCycle = Math.max(0, i.mode === "received" ? i.planGap : i.billsDue + i.essentialsLeft);
  const needed = thisCycle + Math.max(0, i.nextNeeds);
  const needs = Math.min(afterTax, needed);
  const nextNeeds = Math.max(0, needs - thisCycle);
  const shortfall = Math.max(0, needed - afterTax);
  const free = afterTax - needs;

  const fundMonths = i.monthlyEssentials > 0 ? i.emergencyFund / i.monthlyEssentials : 0;
  const stage: SplitResult["stage"] = shortfall > 0 ? "short" : fundMonths < 1 ? "starter" : fundMonths < TARGET_MONTHS ? "building" : "full";
  const saveShare = stage === "starter" ? 0.5 : 0.4;
  const save = Math.round(free * saveShare);
  const personal = free - save;
  // Emergency fund first, but not only: long-term savings start growing too.
  const target = i.monthlyEssentials * TARGET_MONTHS;
  const fundGap = i.monthlyEssentials > 0 ? Math.max(0, target - i.emergencyFund) : save;
  const emergencyShare = stage === "starter" ? EMERGENCY_SHARE_STARTER : stage === "building" ? EMERGENCY_SHARE_BUILDING : 0;
  const emergency = Math.min(fundGap, Math.round(save * emergencyShare));
  const longTerm = save - emergency;
  const spendDays = i.daysLeft + (i.nextNeeds > 0 ? i.nextDays : 0);
  return {
    tax,
    needs,
    nextNeeds,
    shortfall,
    save,
    emergency,
    longTerm,
    personal,
    personalPerDay: spendDays > 0 ? Math.floor(personal / spendDays) : personal,
    saveShare,
    fundMonths,
    stage,
  };
}

/** Envelopes that are "wants" rather than needs, by name. */
export function isPersonalEnvelope(name: string): boolean {
  return /\b(personal|fun|entertainment|eating out|treats?|spending money|free money|wants?|leisure|pocket money)\b/i.test(name);
}
