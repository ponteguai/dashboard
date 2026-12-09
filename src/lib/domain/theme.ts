import type { SectionKey, StoreTheme } from "@/lib/api/types";
import { ABOUT_MAX, BENEFITS_MAX, parseThemeInput, type ThemeParseResult } from "@/lib/schemas/theme";
import { SECTION_KEYS } from "@/lib/api/types";

// ---------------------------------------------------------------- labels (pt-BR)

export const FONT_PAIR_LABELS: Record<StoreTheme["fontPair"], string> = {
  "modern-sans": "Moderna (sem serifa)",
  "classic-serif": "Clássica (serifada)",
  humanist: "Humanista",
  rounded: "Arredondada",
  elegant: "Elegante",
  tech: "Tecnológica",
};

/** System-font approximations of each pair, only for the sample text in the editor (the storefront loads its own fonts). */
export const FONT_STACKS: Record<StoreTheme["fontPair"], string> = {
  "modern-sans": 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  "classic-serif": 'Georgia, "Times New Roman", serif',
  humanist: '"Segoe UI", Candara, "Trebuchet MS", sans-serif',
  rounded: 'ui-rounded, "Varela Round", Nunito, "Trebuchet MS", sans-serif',
  elegant: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
  tech: 'ui-monospace, "SF Mono", Consolas, "Liberation Mono", monospace',
};

export const RADIUS_LABELS: Record<StoreTheme["radius"], string> = { none: "Reto", sm: "Suave", md: "Médio", lg: "Arredondado", full: "Pílula" };
export const DENSITY_LABELS: Record<StoreTheme["density"], string> = { compact: "Compacta", comfortable: "Confortável", spacious: "Espaçosa" };
export const HEADER_LABELS: Record<StoreTheme["layout"]["header"], string> = { left: "Logo à esquerda", centered: "Centralizado", minimal: "Minimalista" };
export const HERO_LABELS: Record<StoreTheme["layout"]["hero"], string> = {
  none: "Sem destaque",
  banner: "Banner",
  split: "Dividido (texto e imagem)",
  centered: "Centralizado",
};
export const GRID_LABELS: Record<StoreTheme["layout"]["grid"], string> = { "grid-2": "2 colunas", "grid-3": "3 colunas", "grid-4": "4 colunas", list: "Lista" };
export const CARD_LABELS: Record<StoreTheme["layout"]["card"], string> = { flat: "Plano", bordered: "Com borda", shadow: "Com sombra", overlay: "Texto sobre a imagem" };
export const FOOTER_LABELS: Record<StoreTheme["layout"]["footer"], string> = { simple: "Simples", columns: "Em colunas" };
export const SECTION_LABELS: Record<SectionKey, string> = {
  featured: "Produtos em destaque",
  about: "Sobre a loja",
  benefits: "Vantagens",
  contact: "Contato",
};

export const PALETTE_LABELS = {
  primary: "Principal (botões e destaques)",
  accent: "Destaque (opcional)",
  background: "Fundo da página",
  surface: "Fundo dos cartões",
  text: "Texto",
  muted: "Texto secundário (opcional)",
} as const;

export type PaletteKey = keyof StoreTheme["palette"];
export const PALETTE_KEYS = Object.keys(PALETTE_LABELS) as PaletteKey[];

/** Colors shown as swatches, in a stable order, skipping the unset optional ones. */
export function paletteSwatches(palette: StoreTheme["palette"]): Array<{ key: PaletteKey; label: string; color: string }> {
  return PALETTE_KEYS.flatMap((key) => {
    const color = palette[key];
    return color ? [{ key, label: PALETTE_LABELS[key], color }] : [];
  });
}

/** One-line description of the main layout choices, for cards and the summary. */
export function layoutSummary(theme: StoreTheme): string[] {
  return [
    `Fonte: ${FONT_PAIR_LABELS[theme.fontPair]}`,
    `Cantos: ${RADIUS_LABELS[theme.radius].toLowerCase()}`,
    `Densidade: ${DENSITY_LABELS[theme.density].toLowerCase()}`,
    `Cabeçalho: ${HEADER_LABELS[theme.layout.header].toLowerCase()}`,
    `Destaque: ${HERO_LABELS[theme.layout.hero].toLowerCase()}`,
    `Produtos: ${GRID_LABELS[theme.layout.grid].toLowerCase()}, cartão ${CARD_LABELS[theme.layout.card].toLowerCase()}`,
  ];
}

// ---------------------------------------------------------------- contrast (mirror of the API's WCAG handling)

const channel = (value: number) => {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

export function relativeLuminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

export const MIN_TEXT_CONTRAST = 4.5;
export const MIN_MUTED_CONTRAST = 3;

export function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

/**
 * What the storefront will actually use: text below 4.5:1 on the background or the card surface is replaced by black or
 * white; muted text below 3:1 falls back to the main text (same rule as the API's `enforceReadable`).
 */
export function effectivePalette(palette: StoreTheme["palette"]): StoreTheme["palette"] {
  const { background, surface } = palette;
  const worst = (candidate: string) => Math.min(contrastRatio(candidate, background), contrastRatio(candidate, surface));
  let text = palette.text;
  if (worst(text) < MIN_TEXT_CONTRAST) text = ["#111827", "#ffffff"].reduce((best, candidate) => (worst(candidate) > worst(best) ? candidate : best));
  const muted = palette.muted !== null && worst(palette.muted) >= MIN_MUTED_CONTRAST ? palette.muted : text;
  return { ...palette, text: text.toLowerCase(), muted };
}

export interface ContrastWarning {
  field: "text" | "muted";
  ratio: number;
  message: string;
}

/** Hints for colors that will be corrected automatically. Invalid hex values are ignored (the field shows its own error). */
export function contrastWarnings(palette: Pick<StoreTheme["palette"], "background" | "surface" | "text" | "muted">): ContrastWarning[] {
  const { background, surface, text, muted } = palette;
  if (![background, surface, text].every(isHexColor)) return [];
  const ratioOf = (color: string) => Math.min(contrastRatio(color, background), contrastRatio(color, surface));
  const warnings: ContrastWarning[] = [];
  const textRatio = ratioOf(text);
  if (textRatio < MIN_TEXT_CONTRAST) {
    const fixed = effectivePalette({ primary: "#000000", accent: null, background, surface, text, muted: null }).text;
    warnings.push({
      field: "text",
      ratio: textRatio,
      message: `O texto tem pouco contraste (${textRatio.toFixed(1)}:1, o mínimo é ${MIN_TEXT_CONTRAST}:1). A loja vai usar ${fixed === "#ffffff" ? "branco" : "preto"} para manter a leitura.`,
    });
  }
  if (muted && isHexColor(muted)) {
    const mutedRatio = ratioOf(muted);
    if (mutedRatio < MIN_MUTED_CONTRAST) {
      warnings.push({
        field: "muted",
        ratio: mutedRatio,
        message: `O texto secundário tem pouco contraste (${mutedRatio.toFixed(1)}:1, o mínimo é ${MIN_MUTED_CONTRAST}:1). A loja vai usar a cor do texto principal.`,
      });
    }
  }
  return warnings;
}

// ---------------------------------------------------------------- sections editor (toggle + reorder)

export interface SectionState {
  key: SectionKey;
  enabled: boolean;
}

/** Enabled sections first, in the theme's order, then the disabled ones in canonical order. */
export function sectionStates(sections: readonly SectionKey[]): SectionState[] {
  const enabled = [...new Set(sections)].filter((key) => (SECTION_KEYS as readonly string[]).includes(key));
  return [...enabled.map((key) => ({ key, enabled: true })), ...SECTION_KEYS.filter((key) => !enabled.includes(key)).map((key) => ({ key, enabled: false }))];
}

/** The theme's `sections`: only the enabled ones, in list order. */
export function sectionsFromStates(states: readonly SectionState[]): SectionKey[] {
  return states.filter((state) => state.enabled).map((state) => state.key);
}

/** Moves an item by `delta` positions (clamped); returns the same array when nothing changes. */
export function moveSection(states: readonly SectionState[], index: number, delta: -1 | 1): SectionState[] {
  const target = index + delta;
  if (index < 0 || index >= states.length || target < 0 || target >= states.length) return [...states];
  const next = [...states];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

export function toggleSection(states: readonly SectionState[], key: SectionKey, enabled: boolean): SectionState[] {
  return states.map((state) => (state.key === key ? { ...state, enabled } : state));
}

// ---------------------------------------------------------------- manual editor draft (strings in, theme out)

export interface ThemeDraft {
  primary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  fontPair: StoreTheme["fontPair"];
  radius: StoreTheme["radius"];
  density: StoreTheme["density"];
  header: StoreTheme["layout"]["header"];
  hero: StoreTheme["layout"]["hero"];
  grid: StoreTheme["layout"]["grid"];
  card: StoreTheme["layout"]["card"];
  footer: StoreTheme["layout"]["footer"];
  headline: string;
  subheadline: string;
  ctaLabel: string;
  sections: SectionState[];
  about: string;
  benefits: Array<{ title: string; text: string }>;
}

/** A neutral starting point when the store has no custom design yet. */
export function defaultTheme(primary: string | null = null): StoreTheme {
  return {
    version: 1,
    palette: { primary: primary && isHexColor(primary) ? primary.toLowerCase() : "#0f766e", accent: null, background: "#ffffff", surface: "#f6f7f9", text: "#1a2230", muted: "#5b6675" },
    fontPair: "modern-sans",
    radius: "md",
    density: "comfortable",
    layout: { header: "left", hero: "banner", grid: "grid-3", card: "bordered", footer: "simple" },
    hero: { headline: "Bem-vindo à nossa loja", subheadline: null, ctaLabel: "Ver produtos" },
    sections: ["featured", "about", "contact"],
    about: null,
    benefits: [],
  };
}

export function themeToDraft(theme: StoreTheme): ThemeDraft {
  return {
    primary: theme.palette.primary,
    accent: theme.palette.accent ?? "",
    background: theme.palette.background,
    surface: theme.palette.surface,
    text: theme.palette.text,
    muted: theme.palette.muted ?? "",
    fontPair: theme.fontPair,
    radius: theme.radius,
    density: theme.density,
    header: theme.layout.header,
    hero: theme.layout.hero,
    grid: theme.layout.grid,
    card: theme.layout.card,
    footer: theme.layout.footer,
    headline: theme.hero.headline,
    subheadline: theme.hero.subheadline ?? "",
    ctaLabel: theme.hero.ctaLabel,
    sections: sectionStates(theme.sections),
    about: theme.about ?? "",
    benefits: theme.benefits.map((benefit) => ({ ...benefit })),
  };
}

/** Raw (unvalidated) theme object built from the draft; blank optional fields become `null`. */
export function draftToThemeInput(draft: ThemeDraft): unknown {
  const blankToNull = (value: string) => (value.trim() === "" ? null : value.trim());
  return {
    version: 1,
    palette: {
      primary: draft.primary.trim(),
      accent: blankToNull(draft.accent),
      background: draft.background.trim(),
      surface: draft.surface.trim(),
      text: draft.text.trim(),
      muted: blankToNull(draft.muted),
    },
    fontPair: draft.fontPair,
    radius: draft.radius,
    density: draft.density,
    layout: { header: draft.header, hero: draft.hero, grid: draft.grid, card: draft.card, footer: draft.footer },
    hero: { headline: draft.headline, subheadline: blankToNull(draft.subheadline), ctaLabel: draft.ctaLabel },
    sections: sectionsFromStates(draft.sections),
    about: blankToNull(draft.about),
    benefits: draft.benefits.map((benefit) => ({ title: benefit.title, text: benefit.text })),
  };
}

/** Draft -> validated theme, or field errors keyed by dotted path. */
export function draftToTheme(draft: ThemeDraft): ThemeParseResult {
  return parseThemeInput(draftToThemeInput(draft));
}

/** True when two themes are the same design (used to enable "Salvar" only when something changed). */
export function sameTheme(a: StoreTheme | null, b: StoreTheme | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export const THEME_LIMITS = { aboutMax: ABOUT_MAX, benefitsMax: BENEFITS_MAX } as const;

// ---------------------------------------------------------------- preview expiry

/** The API's preview tokens live 30 minutes. */
export const PREVIEW_TTL_MS = 30 * 60 * 1000;

/** `expiresAt` is ISO; a small safety margin makes the UI refresh a bit early instead of showing a dead preview. */
export function isPreviewExpired(expiresAt: string | null | undefined, now: number = Date.now(), marginMs = 15_000): boolean {
  if (!expiresAt) return true;
  const at = Date.parse(expiresAt);
  return Number.isNaN(at) || at - marginMs <= now;
}

export function minutesLeft(expiresAt: string, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 60_000));
}
