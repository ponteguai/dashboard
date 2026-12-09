import { describe, expect, it } from "vitest";
import { buildHref, buildPageInfo, firstParam, pageRequest, parsePageSize } from "./pagination";

describe("parsePageSize", () => {
  it("accepts only the offered sizes and falls back to 25", () => {
    for (const size of [10, 25, 50, 100]) expect(parsePageSize(String(size))).toBe(size);
    expect(parsePageSize(["50", "10"])).toBe(50);
    expect(parsePageSize(10)).toBe(10);
    for (const junk of ["0", "7", "1000", "abc", "", undefined, "-25"]) expect(parsePageSize(junk)).toBe(25);
  });
});

describe("pageRequest", () => {
  it("maps ?page and ?pageSize to offset/limit and asks for one extra row", () => {
    expect(pageRequest(undefined)).toEqual({ page: 1, pageSize: 25, offset: 0, fetchLimit: 26 });
    expect(pageRequest("3")).toEqual({ page: 3, pageSize: 25, offset: 50, fetchLimit: 26 });
    expect(pageRequest(["2", "9"], "10")).toEqual({ page: 2, pageSize: 10, offset: 10, fetchLimit: 11 });
    expect(pageRequest("2", "50")).toEqual({ page: 2, pageSize: 50, offset: 50, fetchLimit: 51 });
  });

  it("falls back to the first page for junk", () => {
    for (const value of ["0", "-2", "abc", "", "1e9", "99999"]) expect(pageRequest(value).page).toBe(1);
  });

  it("never asks the API for more than its 100-row cap", () => {
    expect(pageRequest("1", "100").fetchLimit).toBe(100);
  });
});

describe("buildPageInfo with X-Total-Count", () => {
  const request = pageRequest("2", "10");
  const items = (count: number) => Array.from({ length: count }, (_, index) => index);

  it("reports the range, the exact number of pages and whether there is a next page", () => {
    const { rows, info } = buildPageInfo(request, { items: items(11), total: 35 });
    expect(rows).toHaveLength(10);
    expect(info).toMatchObject({ page: 2, pageSize: 10, count: 10, from: 11, to: 20, total: 35, totalPages: 4, hasPrev: true, hasNext: true, outOfRange: false });
  });

  it("is exact on the last page and when the total is a multiple of the page size", () => {
    expect(buildPageInfo(pageRequest("4", "10"), { items: items(5), total: 35 }).info).toMatchObject({ from: 31, to: 35, hasNext: false, totalPages: 4 });
    expect(buildPageInfo(request, { items: items(10), total: 20 }).info.hasNext).toBe(false);
    // at the 100-row cap there is no peek row: the total is what knows
    expect(buildPageInfo(pageRequest("1", "100"), { items: items(100), total: 100 }).info.hasNext).toBe(false);
    expect(buildPageInfo(pageRequest("1", "100"), { items: items(100), total: 101 }).info.hasNext).toBe(true);
  });

  it("handles an empty list and an empty filter result", () => {
    expect(buildPageInfo(pageRequest("1"), { items: [], total: 0 }).info).toMatchObject({ count: 0, from: 0, to: 0, total: 0, totalPages: 1, hasNext: false, outOfRange: false });
  });

  it("flags a page past the end so the UI can link to the last one", () => {
    const { info } = buildPageInfo(pageRequest("9", "10"), { items: [], total: 35 });
    expect(info).toMatchObject({ outOfRange: true, totalPages: 4, from: 0, hasNext: false });
  });
});

describe("buildPageInfo without the header (total: null)", () => {
  it("falls back to the extra row to know about a next page", () => {
    const request = pageRequest("1", "10");
    expect(buildPageInfo(request, { items: Array.from({ length: 11 }, (_, i) => i), total: null }).info).toMatchObject({ count: 10, total: null, totalPages: null, hasNext: true });
    expect(buildPageInfo(request, { items: Array.from({ length: 10 }, (_, i) => i), total: null }).info.hasNext).toBe(false);
  });

  it("guesses 'maybe more' from a full page at the 100-row cap, where there is no extra row", () => {
    const request = pageRequest("1", "100");
    expect(buildPageInfo(request, { items: Array.from({ length: 100 }, (_, i) => i), total: null }).info.hasNext).toBe(true);
    expect(buildPageInfo(request, { items: Array.from({ length: 99 }, (_, i) => i), total: null }).info.hasNext).toBe(false);
  });

  it("treats an empty page after the first as out of range (no total to link to)", () => {
    expect(buildPageInfo(pageRequest("3", "10"), { items: [], total: null }).info).toMatchObject({ outOfRange: true, totalPages: null });
  });
});

describe("buildHref", () => {
  it("keeps params, applies overrides and drops empty values", () => {
    expect(buildHref("/orders", { status: "paid", q: "ana", page: "2" }, { page: 3 })).toBe("/orders?status=paid&q=ana&page=3");
    expect(buildHref("/orders", { status: "paid", page: "2" }, { page: undefined })).toBe("/orders?status=paid");
    expect(buildHref("/orders", {}, {})).toBe("/orders");
    expect(buildHref("/orders", { q: ["a", "b"], x: "" })).toBe("/orders?q=a");
  });

  it("keeps the search and page size when changing page, and resets the page when the size changes", () => {
    expect(buildHref("/products", { q: "cabo", pageSize: "50", page: "3" }, { page: 4 })).toBe("/products?q=cabo&pageSize=50&page=4");
    expect(buildHref("/products", { q: "cabo", pageSize: "50", page: "3" }, { page: undefined, pageSize: 10 })).toBe("/products?q=cabo&pageSize=10");
  });
});

describe("firstParam", () => {
  it("returns the trimmed first value or undefined", () => {
    expect(firstParam(" x ")).toBe("x");
    expect(firstParam(["a", "b"])).toBe("a");
    expect(firstParam("  ")).toBeUndefined();
    expect(firstParam(undefined)).toBeUndefined();
  });
});
