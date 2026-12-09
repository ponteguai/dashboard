import { z } from "zod";
import "@/lib/actions/form"; // registers the pt locale for zod's own messages
import type { StoreTheme } from "@/lib/api/types";
import { CARD_STYLES, DENSITIES, FONT_PAIRS, FOOTER_STYLES, GRID_STYLES, HEADER_STYLES, HERO_STYLES, RADII, SECTION_KEYS } from "@/lib/api/types";

export const HEADLINE_MAX = 80;
export const SUBHEADLINE_MAX = 160;
export const CTA_MAX = 24;
export const ABOUT_MAX = 500;
export const BENEFITS_MAX = 4;
export const BENEFIT_TITLE_MAX = 30;
export const BENEFIT_TEXT_MAX = 80;

const NOT_ALLOWED = "valor não permitido.";

const color = z
  .string({ error: "use o formato #rrggbb." })
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "use o formato #rrggbb (ex.: #1a2b3c).")
  .transform((value) => value.toLowerCase());

/** Plain text (same rules as the API): whitespace collapsed, no markup or control characters, length-limited. */
const text = (max: number) =>
  z
    .string({ error: "texto inválido." })
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .refine((value) => value.length <= max, `use no máximo ${max} caracteres.`)
    .refine((value) => !/[<>\u0000-\u001f]/.test(value), "não use < > nem caracteres de controle.");

const required = (schema: ReturnType<typeof text>) => schema.refine((value) => value.length >= 1, "campo obrigatório.");
const optionalText = (max: number) => text(max).nullable().optional().transform((value) => (value ? value : null));

const enumOf = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values, { error: NOT_ALLOWED });

/** Mirror of the API's `parseStoreTheme` (shape, allowed values, limits), with pt-BR messages keyed by dotted path. */
export const storeThemeSchema = z
  .object({
    version: z.literal(1),
    palette: z.object({
      primary: color,
      accent: color.nullable().optional().transform((value) => value ?? null),
      background: color,
      surface: color,
      text: color,
      muted: color.nullable().optional().transform((value) => value ?? null),
    }),
    fontPair: enumOf(FONT_PAIRS),
    radius: enumOf(RADII),
    density: enumOf(DENSITIES),
    layout: z.object({
      header: enumOf(HEADER_STYLES),
      hero: enumOf(HERO_STYLES),
      grid: enumOf(GRID_STYLES),
      card: enumOf(CARD_STYLES),
      footer: enumOf(FOOTER_STYLES),
    }),
    hero: z.object({
      headline: required(text(HEADLINE_MAX)),
      subheadline: optionalText(SUBHEADLINE_MAX),
      ctaLabel: required(text(CTA_MAX)),
    }),
    sections: z
      .array(enumOf(SECTION_KEYS))
      .max(SECTION_KEYS.length, "no máximo 4 seções.")
      .transform((list) => [...new Set(list)]),
    about: optionalText(ABOUT_MAX),
    benefits: z.array(z.object({ title: required(text(BENEFIT_TITLE_MAX)), text: text(BENEFIT_TEXT_MAX) })).max(BENEFITS_MAX, `no máximo ${BENEFITS_MAX} vantagens.`),
  })
  .strict();

export type ThemeParseResult = { success: true; theme: StoreTheme } | { success: false; fieldErrors: Record<string, string> };

/** Validates a theme object; field errors are keyed by dotted path (`hero.headline`, `benefits.1.title`, `palette.primary`). */
export function parseThemeInput(value: unknown): ThemeParseResult {
  const result = storeThemeSchema.safeParse(value);
  if (result.success) return { success: true, theme: result.data as StoreTheme };
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.map(String).join(".") || "_";
    if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
  }
  return { success: false, fieldErrors };
}
