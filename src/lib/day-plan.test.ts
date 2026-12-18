import { describe, expect, it } from "vitest";
import { type DayPlanRow, earmarks, frequentSpends, pickEnvelope, planCategory, planState, roomForDay } from "./day-plan";

let n = 0;
const plan = (o: Partial<DayPlanRow>): DayPlanRow => ({
  id: `p${++n}`, cycle_id: "c", cycle_item_id: null, date: "2026-12-18", title: "x", amount_cents: 100,
  category: null, transaction_id: null, skipped: false, sort_order: 0, ...o,
});

const envs = [
  { id: "g", name: "Groceries", category: "Living", remaining: 50000 },
  { id: "t", name: "Transport", category: "Living", remaining: 30000 },
  { id: "p", name: "Personal", category: "Living", remaining: 20000 },
];

describe("day plans", () => {
  it("knows open, done and skipped", () => {
    expect(planState(plan({}))).toBe("open");
    expect(planState(plan({ transaction_id: "t" }))).toBe("done");
    expect(planState(plan({ skipped: true }))).toBe("skipped");
  });

  it("earmarks only open plans, per envelope", () => {
    const m = earmarks([
      plan({ cycle_item_id: "g", amount_cents: 500 }),
      plan({ cycle_item_id: "g", amount_cents: 300 }),
      plan({ cycle_item_id: "g", amount_cents: 900, transaction_id: "t" }),
      plan({ cycle_item_id: "t", amount_cents: 200, skipped: true }),
      plan({ amount_cents: 50 }),
      plan({ cycle_item_id: "g", amount_cents: 1000, date: "2026-12-10" }),
    ], "2026-12-18");
    expect(m.get("g")).toBe(800);
    expect(m.get("t")).toBeUndefined();
    expect(m.get("")).toBe(50);
  });

  it("takes a plan from the envelope that fits it", () => {
    expect(pickEnvelope("groceries", envs)?.id).toBe("g");
    expect(pickEnvelope("transport", envs)?.id).toBe("t");
    // A want with no envelope of its own comes out of the want envelope.
    expect(pickEnvelope("eating_out", envs)?.id).toBe("p");
    // A need with no match: the envelope with the most left.
    expect(pickEnvelope("health", envs)?.id).toBe("g");
    expect(pickEnvelope(null, envs)?.id).toBe("g");
    expect(pickEnvelope("groceries", [])).toBeNull();
  });

  it("works out a plan's category from its title, then its envelope", () => {
    expect(planCategory("Uber home")).toBe("transport");
    // A trip for a client is a business cost (and tax-deductible), so that wins.
    expect(planCategory("Uber to client")).toBe("business");
    expect(planCategory("Lunch at Nando's")).toBe("eating_out");
    expect(planCategory("Stuff", { name: "Groceries", category: null })).toBe("groceries");
    expect(planCategory("Stuff")).toBe("other");
  });

  it("spreads what's left over the remaining days, after earlier plans", () => {
    const base = { envelopeRemaining: 10000, today: "2026-12-18", end: "2026-12-22" };
    expect(roomForDay({ ...base, plans: [], day: "2026-12-18" })).toBe(2000);
    // R30 planned today leaves R70 for the four days from tomorrow.
    expect(roomForDay({ ...base, plans: [plan({ amount_cents: 3000 })], day: "2026-12-19" })).toBe(1750);
    // Logged plans are already in envelopeRemaining, so they don't count twice.
    expect(roomForDay({ ...base, plans: [plan({ amount_cents: 3000, transaction_id: "t" })], day: "2026-12-19" })).toBe(2500);
    expect(roomForDay({ ...base, plans: [], day: "2026-12-23" })).toBe(0);
    expect(roomForDay({ ...base, envelopeRemaining: -500, plans: [], day: "2026-12-18" })).toBe(0);
  });

  it("suggests what you log often, with a typical amount", () => {
    const e = (note: string | null, amount_cents: number, date = "2026-12-01", envelope: string | null = "Transport", kind?: string) => ({ note, amount_cents, date, envelope, kind });
    const out = frequentSpends([
      e("Uber", 8000), e("uber ", 9000), e("UBER", 50000, "2026-12-05"),
      e("Coffee", 3500, "2026-12-02", "Personal"), e("coffee", 4500, "2026-12-03", "Personal"),
      e("Once", 100), e(null, 100), e("Lent", 100, "2026-12-01", null, "lend"), e("Lent", 100, "2026-12-01", null, "lend"),
    ]);
    expect(out.map((f) => f.title)).toEqual(["Uber", "Coffee"]);
    expect(out[0]).toMatchObject({ amount: 9000, count: 3, cycleItemName: "Transport" });
    expect(out[1]).toMatchObject({ amount: 4000, cycleItemName: "Personal" });
  });
});
