import { describe, expect, it } from "vitest";
import { type SplitInput, isPersonalEnvelope, splitMoney } from "./split";

const base: SplitInput = {
  amount: 470000,
  mode: "have",
  billsDue: 0,
  essentialsLeft: 286200,
  planGap: 0,
  emergencyFund: 763700,
  monthlyEssentials: 824500,
  daysLeft: 10,
  nextNeeds: 0,
  nextDays: 0,
  setAsideTax: false,
};

describe("splitMoney", () => {
  it("keeps needs, then halves the rest while the emergency fund is under a month", () => {
    const r = splitMoney(base);
    expect(r).toMatchObject({ needs: 286200, shortfall: 0, save: 91900, personal: 91900, personalPerDay: 9190, stage: "starter" });
    expect(r.needs + r.save + r.personal).toBe(470000);
  });

  it("saves 40% of what's free once there's a month's cushion (the 20:30 of 50/30/20)", () => {
    const r = splitMoney({ ...base, emergencyFund: 1000000 });
    expect(r.stage).toBe("building");
    expect(r.save).toBe(73520);
    expect(r.personal).toBe(110280);
  });

  it("says when the fund is full", () => {
    expect(splitMoney({ ...base, emergencyFund: 6 * 824500 }).stage).toBe("full");
  });

  it("flags a shortfall and splits nothing", () => {
    const r = splitMoney({ ...base, amount: 200000, billsDue: 50000 });
    expect(r).toMatchObject({ needs: 200000, shortfall: 136200, save: 0, personal: 0, stage: "short" });
  });

  it("received money funds the unfunded plan, and can set tax aside", () => {
    const r = splitMoney({ ...base, mode: "received", amount: 100000, planGap: 20000, setAsideTax: true });
    expect(r.tax).toBe(18000);
    expect(r.needs).toBe(20000);
    expect(r.save + r.personal).toBe(62000);
    expect(r.tax + r.needs + r.save + r.personal).toBe(100000);
  });

  it("ignores the tax box for money already in the bank", () => {
    expect(splitMoney({ ...base, setAsideTax: true }).tax).toBe(0);
  });
});

describe("emergency fund and long-term savings", () => {
  it("two-thirds to the emergency fund under a month, half up to six, none after", () => {
    const starter = splitMoney(base);
    expect(starter.emergency).toBe(Math.round(starter.save * 2 / 3));
    expect(starter.emergency + starter.longTerm).toBe(starter.save);
    const building = splitMoney({ ...base, emergencyFund: 2 * 824500 });
    expect(building.emergency).toBe(Math.round(building.save / 2));
    const full = splitMoney({ ...base, emergencyFund: 6 * 824500 });
    expect(full).toMatchObject({ emergency: 0, longTerm: full.save });
  });

  it("never puts more in the emergency fund than it needs to reach six months", () => {
    const r = splitMoney({ ...base, amount: 5000000, emergencyFund: 6 * 824500 - 10000 });
    expect(r.stage).toBe("building");
    expect(r.emergency).toBe(10000);
    expect(r.longTerm).toBe(r.save - 10000);
  });
});

describe("splitMoney near the end of a cycle", () => {
  it("keeps the next cycle's essentials and spreads spending over both cycles", () => {
    // 5 days left, R679 still due, January needs R8 245: R29 000 in the bank.
    const r = splitMoney({ ...base, amount: 2900000, billsDue: 67900, essentialsLeft: 0, emergencyFund: 655628, daysLeft: 5, nextNeeds: 824500, nextDays: 31 });
    expect(r.needs).toBe(892400);
    expect(r.nextNeeds).toBe(824500);
    expect(r.stage).toBe("starter");
    expect(r.save).toBe(1003800);
    expect(r.emergency).toBe(669200);
    expect(r.longTerm).toBe(334600);
    expect(r.personalPerDay).toBe(Math.floor(1003800 / 36));
  });

  it("puts this cycle first when money is short", () => {
    const r = splitMoney({ ...base, amount: 300000, billsDue: 100000, essentialsLeft: 0, nextNeeds: 824500, nextDays: 31 });
    expect(r).toMatchObject({ needs: 300000, nextNeeds: 200000, shortfall: 624500, stage: "short" });
  });
});

describe("isPersonalEnvelope", () => {
  it("tells wants from needs by name", () => {
    expect(["Personal", "Free money", "Eating out", "Fun"].every(isPersonalEnvelope)).toBe(true);
    expect(["Groceries", "Transport", "Profound Productions", "Airtime and data"].some(isPersonalEnvelope)).toBe(false);
  });
});
