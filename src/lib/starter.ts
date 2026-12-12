import type { Cents } from "./money";
import { parseRandToCents } from "./money";

/**
 * The "Add the basics" form for a new, empty Money Desk: common bills and
 * envelopes with blank amounts. Rows left blank are skipped.
 */
export const STARTER_ROWS = [
  { name: "Rent", kind: "bill", dueDay: 1 },
  { name: "Groceries", kind: "envelope", dueDay: null },
  { name: "Transport", kind: "envelope", dueDay: null },
  { name: "Airtime and data", kind: "envelope", dueDay: null },
  { name: "Personal", kind: "envelope", dueDay: null },
  { name: "Savings", kind: "saving", dueDay: 1 },
] as const;

export type StarterKind = "bill" | "envelope" | "saving";

export interface StarterItem {
  name: string;
  kind: StarterKind;
  amount_cents: Cents;
  due_day: number | null;
}

export function parseStarterForm(get: (key: string) => string | null): { ok: true; items: StarterItem[] } | { ok: false; message: string } {
  const items: StarterItem[] = [];
  for (let i = 0; i < STARTER_ROWS.length; i++) {
    const raw = (get(`amount_${i}`) ?? "").trim();
    if (raw === "") continue;
    const row = STARTER_ROWS[i];
    const name = (get(`name_${i}`) ?? "").trim().slice(0, 100) || row.name;
    const cents = parseRandToCents(raw);
    if (cents === null || cents < 0) return { ok: false, message: `"${raw}" for ${name} isn't an amount. Use numbers like 500 or 150.50.` };
    if (cents === 0) continue;
    let due: number | null = null;
    if (row.kind !== "envelope") {
      const d = Number((get(`due_${i}`) ?? "").trim() || row.dueDay);
      if (!Number.isInteger(d) || d < 1 || d > 31) return { ok: false, message: `Pick a day from 1 to 31 for ${name}.` };
      due = d;
    }
    items.push({ name, kind: row.kind, amount_cents: cents, due_day: due });
  }
  if (items.length === 0) return { ok: false, message: "Type an amount next to at least one item." };
  return { ok: true, items };
}
