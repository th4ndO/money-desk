import { describe, expect, it } from "vitest";
import { type Breakdown, breakdown, improvements, livedOn, savingsGrowth } from "./insights";
import type { CycleItemRow } from "./types";

const cycle = { id: "c", name: "November 2026", start_date: "2026-10-23", end_date: "2026-11-22", pocket_cents: 0 };
let n = 0;
const item = (o: Partial<CycleItemRow>): CycleItemRow => ({
  id: `i${++n}`, cycle_id: "c", recurring_item_id: null, name: "x", kind: "bill", category: null, planned_cents: 0,
  due_date: null, paid: true, paid_on: "2026-11-01", actual_cents: null, sort_order: 0, ...o,
});
const tx = (o: Record<string, unknown>) => ({ id: `t${++n}`, cycle_item_id: null, amount_cents: 0, note: null, kind: "spend" as const, repays_id: null, category: null, ...o });

describe("breakdown", () => {
  const groceries = item({ name: "Groceries", kind: "envelope", category: "Living", planned_cents: 136200, paid: false });
  const personal = item({ name: "Personal", kind: "envelope", category: "Living", planned_cents: 100000, paid: false });
  const b = breakdown({
    cycle,
    items: [
      groceries, personal,
      item({ name: "Debt review", category: "Debt", planned_cents: 158500 }),
      item({ name: "Netflix", category: "Subscriptions", planned_cents: 22900, actual_cents: 19900 }),
      item({ name: "Supabase", category: "Work tools", planned_cents: 41200 }),
      item({ name: "Gym", category: "Health", planned_cents: 25000 }),
      item({ name: "Water", category: "Home", planned_cents: 100000, paid: false }),
      item({ name: "Savings", kind: "saving", planned_cents: 100000 }),
    ],
    transactions: [
      tx({ cycle_item_id: groceries.id, amount_cents: 150000, note: "Checkers" }),
      tx({ cycle_item_id: personal.id, amount_cents: 4000, note: "Coffee" }),
      tx({ cycle_item_id: personal.id, amount_cents: 1000, note: "Coffee", kind: "refund" }),
      tx({ cycle_item_id: personal.id, amount_cents: 50000, kind: "lend", counterparty: "Thabo" }),
      tx({ amount_cents: 20000, note: "Movies" }),
    ],
    toReserves: 50000,
  });

  it("files bills and spending by category, money back netted, loans left out", () => {
    expect(Object.fromEntries(b.categories.map((c) => [c.key, c.cents]))).toEqual({
      debt: 158500, groceries: 150000, business: 41200, fitness: 25000, fun: 19900 + 20000, eating_out: 3000,
    });
  });

  it("totals needs, wants, business and savings", () => {
    expect(b.needs).toBe(158500 + 150000);
    expect(b.wants).toBe(25000 + 39900 + 3000);
    expect(b.business).toBe(41200);
    expect(b.savings).toBe(150000);
    expect(b.unplanned).toBe(20000);
    expect(livedOn(b)).toBe(308500 + 67900 + 150000);
  });

  it("knows how much went out of each envelope", () => {
    expect(b.envelopes.find((e) => e.name === "Groceries")).toEqual({ name: "Groceries", planned: 136200, out: 150000 });
    expect(b.envelopes.find((e) => e.name === "Personal")?.out).toBe(53000);
  });
});

const basis = (o: Partial<Breakdown>): Breakdown => ({
  id: "c", name: "November 2026", start: "2026-10-23", end: "2026-11-22", categories: [],
  needs: 0, wants: 0, business: 0, savings: 0, unplanned: 0, envelopes: [], ...o,
});

describe("improvements", () => {
  it("is quiet when everything is within the guides", () => {
    expect(improvements({ basis: basis({ needs: 50000, wants: 30000, savings: 20000 }), ended: [], emergency: { months: 6, target: 6 }, takeHome: 0 })).toEqual([]);
  });

  it("flags low savings with the rands to reach 20%", () => {
    const [tip] = improvements({ basis: basis({ needs: 70000, wants: 25000, savings: 5000 }), ended: [], emergency: null, takeHome: 0 });
    expect(tip.key).toBe("savings");
    expect(tip.title).toBe("Save R150 more a cycle");
    expect(tip.body).toContain("5%");
  });

  it("flags wants over 30% and names the biggest", () => {
    const tips = improvements({
      basis: basis({ needs: 40000, wants: 40000, savings: 20000, categories: [{ key: "eating_out", cents: 30000 }, { key: "fun", cents: 10000 }] }),
      ended: [], emergency: null, takeHome: 0,
    });
    expect(tips.map((t) => t.key)).toEqual(["wants", "subscriptions"]);
    expect(tips[0].title).toBe("Wants took 40%");
    expect(tips[0].body).toContain("Eating out R300");
  });

  it("applies the 20/10 rule to debt against income", () => {
    const b = basis({ needs: 50000, wants: 30000, savings: 20000, categories: [{ key: "debt", cents: 15850 }] });
    expect(improvements({ basis: b, ended: [], emergency: null, takeHome: 100000 })[0].title).toBe("Debt repayments are 16% of income");
    expect(improvements({ basis: b, ended: [], emergency: null, takeHome: 200000 })).toEqual([]);
  });

  it("counts emergency months down, not up", () => {
    const [tip] = improvements({ basis: basis({ needs: 1, savings: 1 }), ended: [], emergency: { months: 0.37, target: 6 }, takeHome: 0 });
    expect(tip.title).toBe("Emergency fund: 0.3 of 6 months");
    expect(tip.tone).toBe("warn");
  });

  it("spots an envelope that keeps running over", () => {
    const e = (out: number) => [{ name: "Groceries", planned: 136200, out }];
    const ended = [basis({ envelopes: e(150000) }), basis({ envelopes: e(140000) }), basis({ envelopes: e(120000) })];
    const [tip] = improvements({ basis: basis({ needs: 50000, wants: 30000, savings: 20000 }), ended, emergency: null, takeHome: 0 });
    expect(tip.title).toBe("Groceries ran over 2 of 3 cycles");
    // Average R1 366.67, rounded up to a whole rand.
    expect(tip.body).toContain("about R1\u00a0367");
  });

  it("never gives more than four", () => {
    const tips = improvements({
      basis: basis({ needs: 30000, wants: 69000, savings: 1000, unplanned: 50000, categories: [{ key: "debt", cents: 30000 }, { key: "fun", cents: 20000 }] }),
      ended: [], emergency: { months: 0, target: 6 }, takeHome: 0,
    });
    expect(tips).toHaveLength(4);
  });
});

it("adds savings up cycle by cycle", () => {
  expect(savingsGrowth([
    { name: "Nov", end: "2026-11-22", savings: 200 },
    { name: "Oct", end: "2026-10-22", savings: 100 },
  ]).map((g) => g.total)).toEqual([100, 300]);
});
