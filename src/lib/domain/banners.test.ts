import { describe, expect, it } from "vitest";
import { bannerProblem, bannerStatus, fromLocalInput, isInternalPath, linkKind, toLocalInput, type BannerDraft } from "./banners";

const draft = (changes: Partial<BannerDraft> = {}): BannerDraft => ({
  imageUrl: "https://cdn.exemplo.com/a.jpg",
  mobileImageUrl: "",
  alt: "Coleção de perfumes",
  title: "",
  text: "",
  ctaLabel: "",
  link: "",
  startsAt: null,
  endsAt: null,
  ...changes,
});

describe("banner links", () => {
  it("tells a page of the store from an external address and from nothing", () => {
    expect(linkKind(null)).toBe("none");
    expect(linkKind("")).toBe("none");
    expect(linkKind("/perfumes")).toBe("page");
    expect(linkKind("https://wa.me/5545999990000")).toBe("url");
  });

  it("accepts only paths of the store as internal pages", () => {
    expect(isInternalPath("/perfumes?marca=dior#topo")).toBe(true);
    for (const value of ["//evil.example.com", "/\\evil", "perfumes", "javascript:alert(1)", "/a b"]) expect(isInternalPath(value), value).toBe(false);
  });
});

describe("bannerProblem", () => {
  it("accepts a picture with a description, with or without link and button", () => {
    expect(bannerProblem(draft())).toBeNull();
    expect(bannerProblem(draft({ link: "/perfumes", ctaLabel: "Ver" }))).toBeNull();
    expect(bannerProblem(draft({ link: "https://wa.me/5545999990000" }))).toBeNull();
  });

  it("reports what is missing or unsafe, in Portuguese", () => {
    expect(bannerProblem(draft({ imageUrl: "" }))).toMatch(/envie a imagem/);
    expect(bannerProblem(draft({ imageUrl: "http://cdn.exemplo.com/a.jpg" }))).toMatch(/https/);
    expect(bannerProblem(draft({ alt: "  " }))).toMatch(/descreva a imagem/);
    expect(bannerProblem(draft({ link: "javascript:alert(1)" }))).toMatch(/link/);
    expect(bannerProblem(draft({ link: "//evil.example.com" }))).toMatch(/link/);
    expect(bannerProblem(draft({ link: "http://loja.exemplo.com" }))).toMatch(/link/);
    expect(bannerProblem(draft({ ctaLabel: "Ver" }))).toMatch(/botão precisa de um link/);
    expect(bannerProblem(draft({ startsAt: "2026-12-26T00:00:00.000Z", endsAt: "2026-12-25T00:00:00.000Z" }))).toMatch(/fim deve ser depois/);
  });
});

describe("bannerStatus", () => {
  const now = new Date("2026-12-20T12:00:00.000Z");
  const status = (changes: { active?: boolean; startsAt?: string | null; endsAt?: string | null }) => bannerStatus({ active: true, startsAt: null, endsAt: null, ...changes }, now);

  it("is off when the owner switched it off, whatever its dates", () => {
    expect(status({ active: false })).toBe("off");
    expect(status({ active: false, startsAt: "2026-12-30T00:00:00.000Z" })).toBe("off");
  });

  it("waits for the start, is visible between the dates (end exclusive) and then ends", () => {
    expect(status({})).toBe("visible");
    expect(status({ startsAt: "2026-12-20T12:00:00.000Z" })).toBe("visible");
    expect(status({ startsAt: "2026-12-20T12:00:00.001Z" })).toBe("scheduled");
    expect(status({ endsAt: "2026-12-20T12:00:00.000Z" })).toBe("ended");
    expect(status({ endsAt: "2026-12-20T12:00:00.001Z" })).toBe("visible");
  });
});

describe("datetime-local conversion", () => {
  it("round-trips an instant through the browser's local time, with blank as null", () => {
    const iso = "2026-12-20T15:30:00.000Z";
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
    expect(toLocalInput(null)).toBe("");
    expect(fromLocalInput("")).toBeNull();
    expect(fromLocalInput("not a date")).toBeNull();
    expect(toLocalInput(iso)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});
