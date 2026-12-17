import { describe, expect, it } from "vitest";
import type { RecurringItemRow } from "./types";
import { emergencyPots, hasDebt, monthlyEssentials, savingsPots, splitSavings, tfsaPot, whereToSave } from "./where-to-save";

const item = (o: Partial<RecurringItemRow>): RecurringItemRow => ({
  id: "x", name: "Thing", kind: "bill", amount_cents: 10_000, due_day: 1, frequency: "monthly", interval_months: null,
  starts_on: "2026-01-01", ends_on: null, category: null, notes: null, active: true, sort_order: 0, ...o,
});
const keys = (fundMonths: number, debt: boolean) => whereToSave({ fundMonths, debt }).map((s) => s.key);

describe("whereToSave", () => {
  it("builds the emergency fund first, with long-term savings alongside", () => {
    expect(keys(0, true)).toEqual(["emergency", "tfsa", "tax"]);
    expect(keys(0.9, false)).toEqual(["emergency", "tfsa", "tax"]);
  });
  it("adds paying off debt once a month is saved", () => {
    expect(keys(2, true)).toEqual(["emergency", "debt", "tfsa", "tax"]);
    expect(keys(2, false)).toEqual(["emergency", "tfsa", "tax"]);
  });
  it("invests once six months are saved, debt first", () => {
    expect(keys(6, false)).toEqual(["tfsa", "ra", "tax"]);
    expect(keys(8, true)).toEqual(["debt", "tfsa", "ra", "tax"]);
  });
  it("states the current TFSA limits", () => {
    expect(whereToSave({ fundMonths: 7, debt: false })[0].why).toContain("R46 000 a year, R500 000");
  });
});

describe("hasDebt", () => {
  it("spots debt by category or name", () => {
    expect(hasDebt([item({ name: "Debt review" })])).toBe(true);
    expect(hasDebt([item({ name: "Car", category: "Debt" })])).toBe(true);
    expect(hasDebt([item({ name: "Credit card" })])).toBe(true);
    expect(hasDebt([item({ name: "Netflix" })])).toBe(false);
    expect(hasDebt([item({ name: "Debt review", active: false })])).toBe(false);
  });
});

describe("monthlyEssentials", () => {
  it("counts bills and needs envelopes, not savings, wants or one-offs", () => {
    const items = [
      item({ name: "Rent", amount_cents: 350_000 }),
      item({ name: "Groceries", kind: "envelope", amount_cents: 150_000 }),
      item({ name: "Personal", kind: "envelope", amount_cents: 100_000 }),
      item({ name: "Savings", kind: "saving", amount_cents: 100_000 }),
      item({ name: "Car service", frequency: "once", amount_cents: 300_000 }),
      item({ name: "Licence", frequency: "every_n_months", interval_months: 12, amount_cents: 120_000 }),
      item({ name: "Old gym", ends_on: "2026-01-31" }),
    ];
    expect(monthlyEssentials(items, "2026-12-17")).toBe(350_000 + 150_000 + 10_000);
  });
});

describe("splitSavings", () => {
  it("emergency part to the fund, long-term part to the TFSA", () => {
    const spots = whereToSave({ fundMonths: 0.4, debt: true });
    expect(spots.map((x) => x.key)).toEqual(["emergency", "tfsa", "tax"]);
    expect(splitSavings({ emergency: 669200, longTerm: 334600 }, spots)).toEqual({ emergency: 669200, tfsa: 334600 });
  });

  it("from a month's cushion, long-term money is halved between debt and the TFSA", () => {
    const spots = whereToSave({ fundMonths: 2, debt: true });
    expect(splitSavings({ emergency: 100000, longTerm: 100000 }, spots)).toEqual({ emergency: 100000, debt: 50000, tfsa: 50000 });
  });

  it("once the fund is full, the RA takes what's past the TFSA's yearly limit", () => {
    const spots = whereToSave({ fundMonths: 7, debt: true });
    expect(splitSavings({ emergency: 0, longTerm: 12000000 }, spots)).toEqual({ debt: 6000000, tfsa: 4600000, ra: 1400000 });
  });
});

describe("pots", () => {
  const pots = [
    { name: "FNB Flexi Fixed Deposit", spendable: true },
    { name: "FNB Tax Free Cash Deposit", spendable: false },
    { name: "STANLIB Unit Trust", spendable: false },
  ];
  it("spendable pots are the emergency fund, the rest are savings", () => {
    expect(emergencyPots(pots).map((p) => p.name)).toEqual(["FNB Flexi Fixed Deposit"]);
    expect(savingsPots(pots).map((p) => p.name)).toEqual(["FNB Tax Free Cash Deposit", "STANLIB Unit Trust"]);
    expect(tfsaPot(savingsPots(pots))?.name).toBe("FNB Tax Free Cash Deposit");
  });
  it("with nothing marked spendable, every pot counts as the emergency fund", () => {
    const none = pots.map((p) => ({ ...p, spendable: false }));
    expect(emergencyPots(none)).toHaveLength(3);
    expect(savingsPots(none)).toHaveLength(0);
  });
});
