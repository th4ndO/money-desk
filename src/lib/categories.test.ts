import { describe, expect, it } from "vitest";
import { CATEGORIES, categoryForEntry, categoryForItem, suggestCategory } from "./categories";

describe("suggestCategory", () => {
  it("knows South African shops and everyday words", () => {
    expect(suggestCategory("Checkers")).toBe("groceries");
    expect(suggestCategory("KFC with Sipho")).toBe("eating_out");
    expect(suggestCategory("Bolt to town")).toBe("transport");
    expect(suggestCategory("Vodacom airtime")).toBe("communication");
    expect(suggestCategory("Dis-Chem")).toBe("health");
    expect(suggestCategory("Mr Price takkies")).toBe("clothing");
    expect(suggestCategory("Prepaid electricity")).toBe("home");
  });
  it("matches whole words only", () => {
    expect(suggestCategory("Sparkles")).toBeNull(); // not "spar"
    expect(suggestCategory("Brain food")).toBeNull(); // not "rain"
  });
  it("prefers the longer match", () => {
    expect(suggestCategory("School fees")).toBe("education");
    expect(suggestCategory("Lunch with client")).toBe("business");
    expect(suggestCategory("Debt review")).toBe("debt");
  });
  it("returns null for nothing to go on", () => {
    expect(suggestCategory("")).toBeNull();
    expect(suggestCategory(null)).toBeNull();
    expect(suggestCategory("xyz")).toBeNull();
  });
});

describe("categoryForItem", () => {
  it("uses the name first, then the typed category", () => {
    expect(categoryForItem("Rain Wi-Fi", "Home")).toBe("communication");
    expect(categoryForItem("Water", "Home")).toBe("home");
    // A gym is recreation (COICOP 09.4) and a want, even when filed under Health.
    expect(categoryForItem("Gym", "Health")).toBe("fitness");
    expect(categoryForItem("Dentist", null)).toBe("health");
    expect(categoryForItem("Netflix", "Subscriptions")).toBe("fun");
    expect(categoryForItem("Supabase", "Work tools")).toBe("business");
    expect(categoryForItem("Liberty life cover", "Insurance")).toBe("insurance");
    expect(categoryForItem("Profound Productions", "Business")).toBe("business");
    expect(categoryForItem("Something", null)).toBe("other");
  });
});

describe("categoryForEntry", () => {
  it("chosen category, then note, then envelope", () => {
    expect(categoryForEntry({ category: "health", note: "Checkers" })).toBe("health");
    expect(categoryForEntry({ note: "Checkers" }, { name: "Personal", category: null })).toBe("groceries");
    expect(categoryForEntry({ note: "stuff" }, { name: "Transport", category: "Living" })).toBe("transport");
    expect(categoryForEntry({ note: null }, null)).toBe("other");
    expect(categoryForEntry({ category: "nonsense" }, { name: "Groceries", category: null })).toBe("groceries");
  });
});

describe("CATEGORIES", () => {
  it("has unique keys and an icon each", () => {
    expect(new Set(CATEGORIES.map((c) => c.key)).size).toBe(CATEGORIES.length);
    expect(CATEGORIES.every((c) => c.icon.length > 0)).toBe(true);
  });
});
