import type { Cents } from "./money";
import type { ISODate } from "./dates";
import type { RecurringItemRow } from "./types";
import { isPersonalEnvelope, TARGET_MONTHS } from "./split";

/**
 * South African limits and rates the advice relies on. Update these each
 * February (Budget) and after Reserve Bank decisions.
 */
export const SA = {
  taxYear: "2026/27",
  tfsaYear: 4_600_000 as Cents, // R46 000 a year from 1 March 2026
  tfsaLifetime: 50_000_000 as Cents, // R500 000 lifetime
  raPercent: 27.5, // of taxable income
  raCap: 43_000_000 as Cents, // R430 000 a year from 1 March 2026
  repo: 7.25, // SARB, 19 Nov 2026
  prime: 10.75,
} as const;

export type SpotKey = "emergency" | "debt" | "tfsa" | "ra" | "tax";

export interface Spot {
  key: SpotKey;
  title: string;
  where: string;
  why: string;
  tag: string;
}

const R = (cents: Cents) => `R${Math.round(cents / 100).toLocaleString("en-ZA").replace(/[\s,]/g, " ")}`;

export const SPOTS: Record<SpotKey, Spot> = {
  emergency: {
    key: "emergency",
    title: "Emergency fund",
    where: "High-interest savings or money market account",
    why: `Instant access. Look for interest close to the repo rate (${SA.repo}%).`,
    tag: "Access anytime",
  },
  debt: {
    key: "debt",
    title: "Pay debt off sooner",
    where: "Extra payments on your debt (ask your debt counsellor first)",
    why: `Debt usually costs more than savings earn. Prime is ${SA.prime}%.`,
    tag: "Saves interest",
  },
  tfsa: {
    key: "tfsa",
    title: "Tax-free savings account",
    where: "A low-fee index fund (ETF) in a TFSA",
    why: `No tax on growth. Up to ${R(SA.tfsaYear)} a year, ${R(SA.tfsaLifetime)} in a lifetime. Leave it 5+ years.`,
    tag: "Long term",
  },
  ra: {
    key: "ra",
    title: "Retirement annuity",
    where: "A low-fee retirement annuity (RA)",
    why: `Cuts your tax now: up to ${SA.raPercent}% of taxable income is deductible. Two-thirds stays locked until retirement.`,
    tag: "Retirement",
  },
  tax: {
    key: "tax",
    title: "Tax money",
    where: "A separate savings account",
    why: "Earns interest until provisional tax is due (end of August and February).",
    tag: "Freelance",
  },
};

/**
 * Where savings should go, in order. The emergency fund is listed until it
 * covers TARGET_MONTHS; long-term savings (a TFSA) always are, so they grow
 * alongside it. Extra debt payments only once there's a month's cushion; an
 * RA (locked away) only once the emergency fund is full. Tax money last.
 */
export function whereToSave({ fundMonths, debt }: { fundMonths: number; debt: boolean }): Spot[] {
  const keys: SpotKey[] =
    fundMonths < TARGET_MONTHS
      ? ["emergency", ...(debt && fundMonths >= 1 ? (["debt"] as const) : []), "tfsa"]
      : [...(debt ? (["debt"] as const) : []), "tfsa", "ra"];
  return [...keys, "tax" as const].map((k) => SPOTS[k]);
}

/** The emergency fund: pots marked spendable, or every pot if none is. */
export function emergencyPots<T extends { spendable: boolean }>(reserves: readonly T[]): T[] {
  const spendable = reserves.filter((r) => r.spendable);
  return spendable.length > 0 ? spendable : [...reserves];
}

/** Long-term savings: the pots that aren't the emergency fund. */
export function savingsPots<T extends { spendable: boolean }>(reserves: readonly T[]): T[] {
  const emergency = emergencyPots(reserves);
  return reserves.filter((r) => !emergency.includes(r));
}

/** A savings pot that looks like a tax-free savings account, by name. */
export function tfsaPot<T extends { name: string }>(pots: readonly T[]): T | undefined {
  return pots.find((p) => /tax.?free|\btfsa\b/i.test(p.name));
}

/** Active recurring bills that look like debt repayments. */
export function hasDebt(items: RecurringItemRow[]): boolean {
  return items.some(
    (i) => i.active && i.kind === "bill" && (/debt/i.test(i.category ?? "") || /\b(debt|loan|credit|card|overdraft|finance)\b/i.test(i.name)),
  );
}

/** A normal month's essentials from Recurring: bills plus needs envelopes, not savings or wants. */
export function monthlyEssentials(items: RecurringItemRow[], today: ISODate): Cents {
  return items
    .filter((i) => i.active && (!i.ends_on || i.ends_on >= today) && i.frequency !== "once")
    .filter((i) => i.kind === "bill" || (i.kind === "envelope" && !isPersonalEnvelope(i.name)))
    .reduce((t, i) => t + (i.frequency === "every_n_months" ? Math.round(i.amount_cents / Math.max(1, i.interval_months ?? 1)) : i.amount_cents), 0);
}

/**
 * How much goes to each place: the emergency part to the emergency fund, the
 * long-term part to debt, then the TFSA (up to the yearly limit), then the
 * RA. With debt and long-term saving both listed, debt takes half. Tax money
 * isn't paid from savings, so it gets no share here.
 */
export function splitSavings(
  { emergency, longTerm }: { emergency: Cents; longTerm: Cents },
  spots: readonly Spot[],
): Partial<Record<SpotKey, Cents>> {
  const out: Partial<Record<SpotKey, Cents>> = {};
  const keys = spots.map((s) => s.key);
  let left = Math.max(0, longTerm);
  const give = (k: SpotKey, cents: Cents) => {
    const c = Math.max(0, Math.min(left, cents));
    if (c > 0) out[k] = (out[k] ?? 0) + c;
    left -= c;
  };
  if (emergency > 0) out.emergency = emergency;
  const longTermKeys = keys.filter((k) => k === "tfsa" || k === "ra");
  if (keys.includes("debt")) give("debt", longTermKeys.length > 0 ? Math.round(left / 2) : left);
  if (keys.includes("tfsa")) give("tfsa", keys.includes("ra") ? SA.tfsaYear : left);
  if (keys.includes("ra")) give("ra", left);
  const first = keys.find((k) => k !== "tax" && k !== "emergency");
  if (left > 0 && first) give(first, left);
  return out;
}
