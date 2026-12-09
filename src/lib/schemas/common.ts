import { z } from "zod";
import "@/lib/actions/form"; // registers the pt locale for zod's own messages
import { isValidIsoDate } from "@/lib/format/date";

export const PHONE_RE = /^\+?[0-9 ()-]{8,20}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const required = (label: string) => `${label}: campo obrigatório.`;

/** Trimmed required text. */
export const requiredText = (label: string, max: number, min = 1) =>
  z
    .string({ error: required(label) })
    .trim()
    .min(min, min <= 1 ? required(label) : `${label}: use pelo menos ${min} caracteres.`)
    .max(max, `${label}: use no máximo ${max} caracteres.`);

/** Optional text: blank -> `undefined` (field omitted from create bodies). */
export const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label}: use no máximo ${max} caracteres.`)
    .optional()
    .transform((value) => (value ? value : undefined));

/** Optional text for updates: blank -> `null` (clears the value in the API). */
export const clearableText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label}: use no máximo ${max} caracteres.`)
    .optional()
    .transform((value) => (value ? value : null));

/** Optional text that must match a pattern when filled; blank -> `undefined`. */
export const optionalPattern = (label: string, pattern: RegExp, message: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label}: use no máximo ${max} caracteres.`)
    .refine((value) => value === "" || pattern.test(value), message)
    .optional()
    .transform((value) => (value ? value : undefined));

/** Like {@link optionalPattern} for updates: blank -> `null`. */
export const clearablePattern = (label: string, pattern: RegExp, message: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label}: use no máximo ${max} caracteres.`)
    .refine((value) => value === "" || pattern.test(value), message)
    .optional()
    .transform((value) => (value ? value : null));

/** Integer centavos posted by `MoneyInput` (hidden field). */
export const centsField = (label: string) =>
  z
    .string({ error: required(label) })
    .trim()
    .regex(/^\d+$/, `${label}: informe um valor válido.`)
    .transform(Number)
    .refine((value) => Number.isSafeInteger(value), `${label}: valor muito alto.`);

/** Optional centavos: blank -> `null`. */
export const optionalCentsField = (label: string) =>
  z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
        ctx.addIssue({ code: "custom", message: `${label}: informe um valor válido.` });
        return z.NEVER;
      }
      return Number(value);
    });

/** HTML checkbox: `on` when checked, absent otherwise. */
export const checkbox = z
  .string()
  .optional()
  .transform((value) => value === "on" || value === "true");

export const uuidField = (label: string) => z.guid({ error: `${label}: identificador inválido.` });

/** A JSON-encoded value posted through a hidden input (dynamic rows). */
export const jsonField = <S extends z.ZodType>(schema: S, label: string) =>
  z
    .string({ error: required(label) })
    .transform((value, ctx) => {
      try {
        return JSON.parse(value) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: `${label}: dados inválidos.` });
        return z.NEVER;
      }
    })
    .pipe(schema);

/** Optional calendar date (`YYYY-MM-DD`): blank -> `null`. */
export const dateField = (label: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === "" || isValidIsoDate(value), `${label}: informe uma data válida.`)
    .optional()
    .transform((value) => (value ? value : null));
