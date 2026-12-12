import { describe, expect, it } from "vitest";
import { type AttentionInput, needsAttention } from "./attention";

const bill = (id: string, name: string, due: string | null, paid = false, planned = 10000) => ({
  id, name, kind: "bill" as const, paid, due_date: due, planned_cents: planned,
});
const env = (name: string, planned: number, remaining: number) => ({
  id: name, name, planned, spent: planned - remaining, lent: 0, repaidFromEarlier: 0, remaining,
});
const base: AttentionInput = {
  today: "2026-12-12",
  cycle: { start_date: "2026-11-23", end_date: "2026-12-22" },
  items: [],
  envelopes: [],
  daysLeft: 11,
  unclosedPrevious: null,
  lastEntryOn: "2026-12-11",
};
const kinds = (i: AttentionInput) => needsAttention(i).map((a) => a.kind);

describe("needsAttention", () => {
  it("is empty when all is well", () => {
    expect(needsAttention({ ...base, items: [bill("a", "Rent", "2026-12-01", true)], envelopes: [env("Groceries", 200000, 150000)] })).toEqual([]);
  });

  it("groups overdue unpaid bills with their ids and total", () => {
    const [a] = needsAttention({
      ...base,
      items: [bill("a", "Rent", "2026-12-01"), bill("b", "Gym", "2026-11-30", false, 5000), bill("c", "Paid", "2026-11-25", true), bill("d", "Later", "2026-12-20")],
    });
    expect(a.kind).toBe("overdue");
    expect(a.title).toBe("2 bills were due before today");
    expect(a.itemIds).toEqual(["b", "a"]);
    expect(a.detail).toContain("Gym and Rent");
    expect(a.detail).toContain("R150");
  });

  it("names a single overdue bill", () => {
    expect(needsAttention({ ...base, items: [bill("a", "Rent", "2026-12-01")] })[0].title).toBe("Rent was due 1 Dec");
  });

  it("warns about bills due in the next three days", () => {
    const titles = needsAttention({
      ...base,
      items: [bill("a", "Wi-Fi", "2026-12-12"), bill("b", "Claude", "2026-12-13"), bill("c", "Gym", "2026-12-15"), bill("d", "Far", "2026-12-16")],
    });
    expect(titles).toHaveLength(1);
    expect(titles[0].title).toBe("3 bills due in the next 3 days");
    expect(titles[0].detail).toBe("Wi-Fi today (R100), Claude tomorrow (R100), Gym 15 Dec (R100)");
    expect(needsAttention({ ...base, items: [bill("b", "Claude", "2026-12-13")] })[0].title).toBe("Claude is due tomorrow");
  });

  it("flags envelopes that are over or nearly empty with days to go", () => {
    expect(kinds({ ...base, envelopes: [env("Personal", 100000, -5000), env("Groceries", 200000, 30000), env("Transport", 100000, 50000)] }))
      .toEqual(["envelope-over", "envelope-low"]);
    // Nearly empty near the end of the cycle is fine.
    expect(kinds({ ...base, daysLeft: 2, envelopes: [env("Groceries", 200000, 30000)] })).toEqual([]);
  });

  it("asks to close an ended cycle", () => {
    const [a] = needsAttention({ ...base, unclosedPrevious: { id: "x", name: "November 2026" } });
    expect(a).toMatchObject({ kind: "close-previous", title: "November has ended", href: "/cycles/x" });
  });

  it("nudges a catch-up after a quiet week, but not at the start of a cycle", () => {
    expect(needsAttention({ ...base, lastEntryOn: "2026-11-05" }).map((a) => a.title)).toEqual(["Nothing logged since 5 Nov"]);
    expect(kinds({ ...base, lastEntryOn: "2026-12-06" })).toEqual([]);
    expect(kinds({ ...base, today: "2026-11-26", lastEntryOn: null })).toEqual([]);
    expect(needsAttention({ ...base, lastEntryOn: null })[0].title).toBe("Nothing logged this cycle yet");
  });
});
