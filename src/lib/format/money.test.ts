import { describe, expect, it } from "vitest";
import { centsToReaisInput, formatBRL, formatPercent, parseReaisToCents, percentChange } from "./money";

describe("formatBRL", () => {
  it("formats centavos with pt-BR grouping and a regular space", () => {
    expect(formatBRL(123456)).toBe("R$ 1.234,56");
    expect(formatBRL(0)).toBe("R$ 0,00");
    expect(formatBRL(5)).toBe("R$ 0,05");
  });
});

describe("parseReaisToCents", () => {
  it.each([
    ["12", 1200],
    ["12,5", 1250],
    ["12,50", 1250],
    ["1.234,56", 123456],
    ["1234,56", 123456],
    ["1234.56", 123456],
    ["R$ 0,99", 99],
    ["1.000", 100000],
    ["0,05", 5],
  ])("parses %s", (input, expected) => {
    expect(parseReaisToCents(input)).toBe(expected);
  });

  it.each(["", "  ", "abc", "1,234,56", "12,345", "1.2.3", "-5", "1,2,3"])("rejects %j", (input) => {
    expect(parseReaisToCents(input)).toBeNull();
  });

  it("rejects values beyond the safe integer range", () => {
    expect(parseReaisToCents("99999999999999999999")).toBeNull();
  });

  it("avoids floating point drift", () => {
    expect(parseReaisToCents("19,99")).toBe(1999);
    expect(parseReaisToCents("0,29")).toBe(29);
  });
});

describe("centsToReaisInput", () => {
  it("renders an editable value without symbols", () => {
    expect(centsToReaisInput(123456)).toBe("1234,56");
    expect(centsToReaisInput(5)).toBe("0,05");
    expect(centsToReaisInput(null)).toBe("");
    expect(centsToReaisInput(undefined)).toBe("");
  });

  it("round-trips with parseReaisToCents", () => {
    for (const cents of [0, 1, 99, 100, 123456, 99999999]) {
      expect(parseReaisToCents(centsToReaisInput(cents))).toBe(cents);
    }
  });
});

describe("percentChange / formatPercent", () => {
  it("compares against the previous period", () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
  });

  it("has no delta without a base", () => {
    expect(percentChange(100, 0)).toBeNull();
  });

  it("formats with sign and pt-BR decimals", () => {
    expect(formatPercent(12.34)).toBe("+12,3%");
    expect(formatPercent(-5)).toBe("-5%");
  });
});
