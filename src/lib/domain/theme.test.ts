import { describe, expect, it } from "vitest";
import type { StoreTheme } from "@/lib/api/types";
import { CARD_STYLES, DENSITIES, FONT_PAIRS, FOOTER_STYLES, GRID_STYLES, HEADER_STYLES, HERO_STYLES, RADII, SECTION_KEYS } from "@/lib/api/types";
import {
  CARD_LABELS,
  DENSITY_LABELS,
  FONT_PAIR_LABELS,
  FONT_STACKS,
  FOOTER_LABELS,
  GRID_LABELS,
  HEADER_LABELS,
  HERO_LABELS,
  RADIUS_LABELS,
  SECTION_LABELS,
  contrastRatio,
  contrastWarnings,
  defaultTheme,
  draftToTheme,
  draftToThemeInput,
  effectivePalette,
  isPreviewExpired,
  layoutSummary,
  minutesLeft,
  moveSection,
  paletteSwatches,
  sameTheme,
  sectionStates,
  sectionsFromStates,
  themeToDraft,
  toggleSection,
} from "./theme";
import { parseThemeInput } from "@/lib/schemas/theme";

const base = (): StoreTheme => ({
  version: 1,
  palette: { primary: "#0f766e", accent: "#f59e0b", background: "#ffffff", surface: "#f6f7f9", text: "#1a2230", muted: "#5b6675" },
  fontPair: "elegant",
  radius: "lg",
  density: "spacious",
  layout: { header: "centered", hero: "split", grid: "grid-4", card: "shadow", footer: "columns" },
  hero: { headline: "Importados com garantia", subheadline: "Do Paraguai para todo o Brasil", ctaLabel: "Comprar agora" },
  sections: ["benefits", "featured", "contact"],
  about: "Somos uma loja familiar.",
  benefits: [{ title: "Envio rápido", text: "Para todo o Brasil" }],
});

describe("labels cover every value the API allows", () => {
  it("has a pt-BR label (and a font stack) for each option", () => {
    const covered: Array<[readonly string[], Record<string, string>]> = [
      [FONT_PAIRS, FONT_PAIR_LABELS],
      [FONT_PAIRS, FONT_STACKS],
      [RADII, RADIUS_LABELS],
      [DENSITIES, DENSITY_LABELS],
      [HEADER_STYLES, HEADER_LABELS],
      [HERO_STYLES, HERO_LABELS],
      [GRID_STYLES, GRID_LABELS],
      [CARD_STYLES, CARD_LABELS],
      [FOOTER_STYLES, FOOTER_LABELS],
      [SECTION_KEYS, SECTION_LABELS],
    ];
    for (const [options, labels] of covered) expect(Object.keys(labels).sort()).toEqual([...options].sort());
  });
});

describe("sections editor", () => {
  it("lists enabled sections first in the theme's order, then the disabled ones", () => {
    expect(sectionStates(["benefits", "featured"])).toEqual([
      { key: "benefits", enabled: true },
      { key: "featured", enabled: true },
      { key: "about", enabled: false },
      { key: "contact", enabled: false },
    ]);
    expect(sectionStates([])).toHaveLength(4);
    expect(sectionStates(["about", "about"]).filter((state) => state.enabled)).toHaveLength(1);
  });

  it("serializes only the enabled ones, in list order", () => {
    const states = sectionStates(["benefits", "featured", "contact"]);
    expect(sectionsFromStates(states)).toEqual(["benefits", "featured", "contact"]);
    expect(sectionsFromStates(toggleSection(states, "featured", false))).toEqual(["benefits", "contact"]);
    expect(sectionsFromStates(toggleSection(states, "about", true))).toEqual(["benefits", "featured", "contact", "about"]);
  });

  it("moves up and down without leaving the list", () => {
    const states = sectionStates(["featured", "about", "benefits"]);
    expect(moveSection(states, 1, -1).map((s) => s.key)).toEqual(["about", "featured", "benefits", "contact"]);
    expect(moveSection(states, 0, 1).map((s) => s.key)).toEqual(["about", "featured", "benefits", "contact"]);
    expect(moveSection(states, 0, -1)).toEqual(states);
    expect(moveSection(states, 3, 1)).toEqual(states);
    expect(moveSection(states, 99, -1)).toEqual(states);
    expect(moveSection(states, 1, -1)).not.toBe(states); // never mutates
    expect(states[0]!.key).toBe("featured");
  });

  it("a reordered, toggled list changes the saved order of the theme", () => {
    const draft = themeToDraft(base());
    const moved = { ...draft, sections: toggleSection(moveSection(draft.sections, 2, -1), "contact", false) };
    const result = draftToTheme(moved);
    expect(result.success && result.theme.sections).toEqual(["benefits", "featured"]);
  });
});

describe("draft <-> theme", () => {
  it("round-trips a theme exactly", () => {
    const theme = base();
    const result = draftToTheme(themeToDraft(theme));
    expect(result).toEqual({ success: true, theme });
  });

  it("turns blank optional fields into null and trims/collapses text", () => {
    const draft = { ...themeToDraft(base()), accent: " ", muted: "", subheadline: "", about: "  ", headline: "  Olá   mundo  " };
    const result = draftToTheme(draft);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.theme.palette.accent).toBeNull();
    expect(result.theme.palette.muted).toBeNull();
    expect(result.theme.hero).toMatchObject({ headline: "Olá mundo", subheadline: null });
    expect(result.theme.about).toBeNull();
  });

  it("lowercases colors and de-duplicates sections like the API", () => {
    const input = draftToThemeInput({ ...themeToDraft(base()), primary: "#0F766E" }) as StoreTheme;
    const result = parseThemeInput({ ...input, sections: ["featured", "featured", "about"] });
    expect(result.success && result.theme.palette.primary).toBe("#0f766e");
    expect(result.success && result.theme.sections).toEqual(["featured", "about"]);
  });

  it("starts a new design from the store's brand color when it is valid", () => {
    expect(defaultTheme("#AA00CC").palette.primary).toBe("#aa00cc");
    expect(defaultTheme("red").palette.primary).toBe("#0f766e");
    expect(parseThemeInput(defaultTheme(null)).success).toBe(true);
  });

  it("compares designs structurally", () => {
    expect(sameTheme(base(), base())).toBe(true);
    expect(sameTheme(base(), { ...base(), radius: "none" })).toBe(false);
    expect(sameTheme(null, null)).toBe(true);
    expect(sameTheme(base(), null)).toBe(false);
  });
});

describe("theme validation (field errors by path, pt-BR)", () => {
  it("enforces the API limits and formats", () => {
    const draft = {
      ...themeToDraft(base()),
      primary: "blue",
      headline: "x".repeat(81),
      subheadline: "x".repeat(161),
      ctaLabel: "",
      about: "x".repeat(501),
      benefits: [
        { title: "", text: "ok" },
        { title: "t".repeat(31), text: "t".repeat(81) },
      ],
    };
    const result = draftToTheme(draft);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.fieldErrors).toMatchObject({
      "palette.primary": "use o formato #rrggbb (ex.: #1a2b3c).",
      "hero.headline": "use no máximo 80 caracteres.",
      "hero.subheadline": "use no máximo 160 caracteres.",
      "hero.ctaLabel": "campo obrigatório.",
      about: "use no máximo 500 caracteres.",
      "benefits.0.title": "campo obrigatório.",
      "benefits.1.title": "use no máximo 30 caracteres.",
      "benefits.1.text": "use no máximo 80 caracteres.",
    });
  });

  it("limits benefits to 4 and rejects markup and control characters", () => {
    const five = { ...themeToDraft(base()), benefits: Array.from({ length: 5 }, (_, i) => ({ title: `T${i}`, text: "x" })) };
    const tooMany = draftToTheme(five);
    expect(tooMany.success).toBe(false);
    if (!tooMany.success) expect(tooMany.fieldErrors.benefits).toBe("no máximo 4 vantagens.");

    const markup = draftToTheme({ ...themeToDraft(base()), headline: "<script>alert(1)</script>" });
    expect(markup.success).toBe(false);
    if (!markup.success) expect(markup.fieldErrors["hero.headline"]).toMatch(/não use </);
    expect(draftToTheme({ ...themeToDraft(base()), about: "linha\u0007sino" }).success).toBe(false);
  });

  it("rejects unknown fields and values outside the allowed lists", () => {
    expect(parseThemeInput({ ...base(), extra: true }).success).toBe(false);
    const bad = parseThemeInput({ ...base(), fontPair: "comic-sans" });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.fieldErrors.fontPair).toBe("valor não permitido.");
    expect(parseThemeInput({ ...base(), sections: ["hacks"] }).success).toBe(false);
    expect(parseThemeInput(null).success).toBe(false);
  });
});

describe("contrast (mirror of the API)", () => {
  it("computes WCAG ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
  });

  it("keeps readable text and replaces unreadable text by black or white", () => {
    const readable = { ...base().palette };
    expect(effectivePalette(readable).text).toBe("#1a2230");

    const pale = { ...base().palette, text: "#eeeeee", muted: "#f0f0f0" };
    expect(effectivePalette(pale).text).toBe("#111827");
    expect(effectivePalette(pale).muted).toBe("#111827"); // muted below 3:1 falls back to the text color

    const dark = { ...base().palette, background: "#111111", surface: "#1c1c1c", text: "#222222", muted: null };
    expect(effectivePalette(dark).text).toBe("#ffffff");
    expect(effectivePalette(dark).muted).toBe("#ffffff");
  });

  it("warns about colors the storefront will correct, and ignores invalid hex", () => {
    expect(contrastWarnings({ background: "#ffffff", surface: "#f6f7f9", text: "#1a2230", muted: "#5b6675" })).toEqual([]);
    const warnings = contrastWarnings({ background: "#ffffff", surface: "#f6f7f9", text: "#dddddd", muted: "#eeeeee" });
    expect(warnings.map((warning) => warning.field)).toEqual(["text", "muted"]);
    expect(warnings[0]!.message).toMatch(/pouco contraste.*preto/);
    expect(contrastWarnings({ background: "oops", surface: "#f6f7f9", text: "#dddddd", muted: null })).toEqual([]);
  });
});

describe("summaries", () => {
  it("lists the swatches that are set and the layout choices in pt-BR", () => {
    const palette = { ...base().palette, accent: null };
    expect(paletteSwatches(palette).map((swatch) => swatch.key)).toEqual(["primary", "background", "surface", "text", "muted"]);
    expect(layoutSummary(base())).toEqual(expect.arrayContaining(["Fonte: Elegante", "Cantos: arredondado", "Destaque: dividido (texto e imagem)"]));
  });
});

describe("preview expiry", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");

  it("treats a token as expired slightly before it really is, and missing/invalid dates as expired", () => {
    expect(isPreviewExpired("2026-12-05T12:30:00Z", now)).toBe(false);
    expect(isPreviewExpired("2026-12-05T12:00:10Z", now)).toBe(true); // inside the 15 s safety margin
    expect(isPreviewExpired("2026-12-05T11:59:00Z", now)).toBe(true);
    expect(isPreviewExpired(null, now)).toBe(true);
    expect(isPreviewExpired("not a date", now)).toBe(true);
    expect(isPreviewExpired("2026-12-05T12:00:10Z", now, 0)).toBe(false);
  });

  it("counts the minutes left, never below zero", () => {
    expect(minutesLeft("2026-12-05T12:30:00Z", now)).toBe(30);
    expect(minutesLeft("2026-12-05T12:00:30Z", now)).toBe(1);
    expect(minutesLeft("2026-12-05T11:00:00Z", now)).toBe(0);
  });
});
