import { describe, expect, it } from "vitest";
import { parseStarterForm } from "./starter";

const form = (o: Record<string, string>) => (k: string) => o[k] ?? null;

describe("parseStarterForm", () => {
  it("keeps only rows with an amount, with their kinds and due days", () => {
    const r = parseStarterForm(form({ amount_0: "3 500", due_0: "25", amount_1: "1500", amount_2: "", amount_5: "0" }));
    expect(r).toEqual({
      ok: true,
      items: [
        { name: "Rent", kind: "bill", amount_cents: 350000, due_day: 25 },
        { name: "Groceries", kind: "envelope", amount_cents: 150000, due_day: null },
      ],
    });
  });

  it("uses a renamed row and the default due day", () => {
    const r = parseStarterForm(form({ name_5: "Emergency fund", amount_5: "200" }));
    expect(r.ok && r.items[0]).toEqual({ name: "Emergency fund", kind: "saving", amount_cents: 20000, due_day: 1 });
  });

  it("explains bad input", () => {
    expect(parseStarterForm(form({}))).toEqual({ ok: false, message: "Type an amount next to at least one item." });
    expect(parseStarterForm(form({ amount_1: "lots" })).ok).toBe(false);
    expect(parseStarterForm(form({ amount_0: "100", due_0: "40" }))).toEqual({ ok: false, message: "Pick a day from 1 to 31 for Rent." });
  });
});
