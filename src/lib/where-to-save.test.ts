import { describe, expect, it } from "vitest";
import type { RecurringItemRow } from "./types";
import { hasDebt, monthlyEssentials, splitSavings, whereToSave } from "./where-to-save";

const item = (o: Partial<RecurringItemRow>): RecurringItemRow => ({
  id: "x", name: "Thing", kind: "bill", amount_cents: 10_000, due_day: 1, frequency: "monthly", interval_months: null,
  starts_on: "2026-01-01", ends_on: null, category: null, notes: null, active: true, sort_order: 0, ...o,
});
const keys = (fundMonths: number, debt: boolean) => whereToSave({ fundMonths, debt }).map((s) => s.key);

describe("whereToSave", () => {
  it("builds the emergency fund first", () => {
    expect(keys(0, true)).toEqual(["emergency", "tax"]);
    expect(keys(0.9, false)).toEqual(["emergency", "tax"]);
  });
  it("adds paying off debt once a month is saved", () => {
    expect(keys(2, true)).toEqual(["emergency", "debt", "tax"]);
    expect(keys(2, false)).toEqual(["emergency", "tax"]);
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
  const monthly = 824500;
  it("puts everything in the emergency fund while it's under target", () => {
    const spots = whereToSave({ fundMonths: 0.8, debt: true });
    expect(splitSavings(1003800, spots, { fund: 655628, monthly })).toEqual({ emergency: 1003800 });
  });

  it("tops the fund up to six months, then pays debt with the rest", () => {
    const spots = whereToSave({ fundMonths: 5.9, debt: true });
    const fund = monthly * 6 - 100000;
    expect(splitSavings(500000, spots, { fund, monthly })).toEqual({ emergency: 100000, debt: 400000 });
  });

  it("once the fund is full, halves between debt and the TFSA, then the RA past the yearly limit", () => {
    const spots = whereToSave({ fundMonths: 7, debt: true });
    expect(splitSavings(1000000, spots, { fund: monthly * 7, monthly })).toEqual({ debt: 500000, tfsa: 500000 });
    expect(splitSavings(12000000, spots, { fund: monthly * 7, monthly })).toEqual({ debt: 6000000, tfsa: 4600000, ra: 1400000 });
  });

  it("gives every rand a place", () => {
    const spots = whereToSave({ fundMonths: 2, debt: false });
    const out = splitSavings(123456, spots, { fund: monthly * 2, monthly });
    expect(Object.values(out).reduce((a, b) => a + b, 0)).toBe(123456);
  });
});
