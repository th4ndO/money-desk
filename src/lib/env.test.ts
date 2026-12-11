import { afterEach, describe, expect, it, vi } from "vitest";
import { FAMILY_EMAILS, allowedEmails, isAllowedEmail, isOwnerEmail, parseEmailList } from "./env";

afterEach(() => vi.unstubAllEnvs());

describe("allowed emails", () => {
  it("parses a comma-separated list, trimmed, lower-cased, without repeats", () => {
    expect(parseEmailList(" Me@X.com, brother@example.com,,me@x.com ,sister@example.com")).toEqual([
      "me@x.com",
      "brother@example.com",
      "sister@example.com",
    ]);
  });

  it("allows every listed account and treats the first as the owner", () => {
    vi.stubEnv("ALLOWED_EMAILS", "me@x.com,brother@example.com");
    vi.stubEnv("ALLOWED_EMAIL", "");
    expect(isAllowedEmail("BROTHER@example.com")).toBe(true);
    expect(isAllowedEmail("other@x.com")).toBe(false);
    expect(isAllowedEmail(undefined)).toBe(false);
    expect(isOwnerEmail("me@x.com")).toBe(true);
    expect(isOwnerEmail("brother@example.com")).toBe(false);
    expect(FAMILY_EMAILS.every(isAllowedEmail)).toBe(true);
  });

  it("still works with the older single ALLOWED_EMAIL", () => {
    vi.stubEnv("ALLOWED_EMAILS", "");
    vi.stubEnv("ALLOWED_EMAIL", "me@x.com");
    expect(allowedEmails()).toEqual(["me@x.com", ...FAMILY_EMAILS]);
    expect(isOwnerEmail("me@x.com")).toBe(true);
  });
});
