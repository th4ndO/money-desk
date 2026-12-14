import { describe, expect, it } from "vitest";
import { type DigestFacts, type NotifyPrefs, composeDigest } from "./notify";

const cycle = { name: "December 2026", start_date: "2026-11-23", end_date: "2026-12-22" };
const quiet: DigestFacts = { cycle, bills: [], unclosed: null, last_entry: "2026-12-14", bank_on: "2026-12-12" };
const all: NotifyPrefs = { details: false, bills: true, log: true, bank: true };
// 2026-12-14 is a Monday; 2026-12-20 a Sunday.
const MON = "2026-12-14";

describe("composeDigest", () => {
  it("stays silent when there's nothing to say", () => {
    expect(composeDigest(quiet, all, MON)).toBeNull();
  });

  it("counts bills without naming them by default", () => {
    const f = { ...quiet, bills: [
      { name: "Debt review", due_date: "2026-12-12", cents: 158500 },
      { name: "Rent", due_date: MON, cents: 350000 },
      { name: "Water", due_date: MON, cents: 100000 },
      { name: "Gym", due_date: "2026-12-15", cents: 25000 },
    ] };
    const m = composeDigest(f, all, MON)!;
    expect(m.body).toBe("1 bill overdue, 2 bills due today, 1 bill due tomorrow.");
    expect(m.body).not.toMatch(/Rent|R\d/);
    expect(m.url).toBe("/");
  });

  it("names bills and amounts when details are on, three at most", () => {
    const f = { ...quiet, bills: [
      { name: "Debt review", due_date: "2026-12-12", cents: 158500 },
      { name: "Rent", due_date: MON, cents: 350000 },
      { name: "Water", due_date: MON, cents: 100000 },
      { name: "Gym", due_date: "2026-12-15", cents: 25000 },
    ] };
    expect(composeDigest(f, { ...all, details: true }, MON)!.body.replace(/\s/g, " ")).toBe(
      "Debt review R1 585 overdue since 12 Dec, Rent R3 500 due today, Water R1 000 due today, and 1 more.",
    );
  });

  it("nudges after three quiet days, counting from the cycle start if nothing was logged since", () => {
    expect(composeDigest({ ...quiet, last_entry: "2026-12-11" }, all, MON)!.body).toBe("Nothing logged for 3 days. Take a minute to catch up.");
    expect(composeDigest({ ...quiet, last_entry: "2026-12-12" }, all, MON)).toBeNull();
    expect(composeDigest({ ...quiet, last_entry: null }, all, MON)!.body).toContain("21 days");
    expect(composeDigest({ ...quiet, last_entry: null, cycle: { ...cycle, start_date: "2026-12-13" } }, all, MON)).toBeNull();
  });

  it("asks for the bank check on Sundays when it's a week old", () => {
    const sun = "2026-12-20";
    const fresh = { ...quiet, last_entry: sun };
    expect(composeDigest({ ...fresh, bank_on: "2026-12-13" }, all, sun)!.url).toBe("/#bank");
    expect(composeDigest({ ...fresh, bank_on: "2026-12-14" }, all, sun)).toBeNull();
    expect(composeDigest({ ...fresh, bank_on: "2026-12-06" }, all, MON)).toBeNull();
  });

  it("announces a new cycle and an old one left open", () => {
    const start = { ...quiet, cycle: { name: "January 2027", start_date: "2026-12-23", end_date: "2027-01-22" }, unclosed: "December 2026", last_entry: null };
    const m = composeDigest(start, all, "2026-12-23")!;
    expect(m.body).toBe("January 2027 starts today. Record what came in and give it jobs.\nDecember 2026 has ended. Close it to carry over what's left.");
    expect(m.url).toBe("/income");
    expect(composeDigest({ ...start, last_entry: "2026-12-29" }, all, "2026-12-29")).toBeNull();
  });

  it("respects each switch", () => {
    const f = { ...quiet, last_entry: null, bills: [{ name: "Rent", due_date: MON, cents: 1 }] };
    expect(composeDigest(f, { details: false, bills: false, log: false, bank: false }, MON)).toBeNull();
  });
});
