import { describe, expect, it } from "vitest";
import { parseRetryAfter, parseTotalCount } from "./page";

describe("parseTotalCount (X-Total-Count)", () => {
  it("reads a non-negative integer", () => {
    expect(parseTotalCount("0")).toBe(0);
    expect(parseTotalCount("137")).toBe(137);
    expect(parseTotalCount(" 42 ")).toBe(42);
  });

  it("returns null for a missing or invalid header instead of failing the page", () => {
    for (const junk of [null, undefined, "", "  ", "abc", "-1", "1.5", "1e3", "12 34", "9".repeat(20), "NaN"]) expect(parseTotalCount(junk as string | null)).toBeNull();
  });
});

describe("parseRetryAfter", () => {
  it("reads seconds and never returns less than 1", () => {
    expect(parseRetryAfter("30")).toBe(30);
    expect(parseRetryAfter("0")).toBe(1);
  });

  it("reads an HTTP date relative to now", () => {
    const now = Date.parse("2026-12-06T12:00:00Z");
    expect(parseRetryAfter("Sun, 06 Dec 2026 12:01:30 GMT", now)).toBe(90);
    expect(parseRetryAfter("Sun, 06 Dec 2026 11:00:00 GMT", now)).toBe(1);
  });

  it("returns null when absent or unreadable", () => {
    for (const junk of [null, undefined, "", "soon", "-5"]) expect(parseRetryAfter(junk as string | null)).toBeNull();
  });
});
