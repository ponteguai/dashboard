"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { theme } from "@/lib/api/theme";
import type { DesignSuggestion, StoreTheme } from "@/lib/api/types";
import { validateSuggestInput } from "@/lib/domain/design-ai";
import { parseThemeInput } from "@/lib/schemas/theme";

const storeIdSchema = z.guid();

/** Saves the design (or `null`: back to the default look). The theme is validated here too, with field errors by path. */
export async function saveThemeAction(storeId: string, value: unknown): Promise<ActionResult<{ theme: StoreTheme | null }>> {
  const id = storeIdSchema.safeParse(storeId);
  if (!id.success) return fail("Loja inválida.");
  let parsed: StoreTheme | null = null;
  if (value !== null) {
    const result = parseThemeInput(value);
    if (!result.success) return fail("Revise os campos destacados e tente novamente.", { fieldErrors: result.fieldErrors });
    parsed = result.theme;
  }

  return withTenant("stores:manage", async ({ tenantId }) => {
    const saved = await theme.save(tenantId, id.data, parsed);
    revalidatePath(`/stores/${id.data}`);
    return ok({ message: parsed ? "Design aplicado à loja." : "A loja voltou ao visual padrão.", theme: saved.theme });
  });
}

/** Signs a 30-minute preview token for an unsaved theme (the iframe opens the real storefront with it). */
export async function previewThemeAction(storeId: string, value: unknown): Promise<ActionResult<{ token: string; expiresAt: string; theme: StoreTheme }>> {
  const id = storeIdSchema.safeParse(storeId);
  if (!id.success) return fail("Loja inválida.");
  const result = parseThemeInput(value);
  if (!result.success) return fail("Revise os campos destacados.", { fieldErrors: result.fieldErrors });

  return withTenant("stores:manage", async ({ tenantId }) => {
    const preview = await theme.preview(tenantId, id.data, result.theme);
    return ok({ token: preview.token, expiresAt: preview.expiresAt, theme: preview.theme });
  });
}

/** Re-issues preview tokens (they expire after 30 minutes) for the themes of the suggestions on screen. */
export async function refreshPreviewsAction(storeId: string, themes: unknown[]): Promise<ActionResult<{ previews: Array<{ token: string; expiresAt: string }> }>> {
  const id = storeIdSchema.safeParse(storeId);
  if (!id.success || !Array.isArray(themes) || themes.length === 0 || themes.length > 3) return fail("Dados inválidos.");
  const parsed = themes.map((value) => parseThemeInput(value));
  const invalid = parsed.find((result) => !result.success);
  if (invalid) return fail("Um dos designs é inválido. Gere as sugestões novamente.");

  return withTenant("stores:manage", async ({ tenantId }) => {
    const previews = await Promise.all(parsed.map((result) => theme.preview(tenantId, id.data, (result as { theme: StoreTheme }).theme)));
    return ok({ previews: previews.map(({ token, expiresAt }) => ({ token, expiresAt })) });
  });
}

export interface SuggestionsResult {
  suggestions: DesignSuggestion[];
  expiresAt: string;
  notes: string[];
}

/**
 * Asks the AI for up to 3 designs. Takes a while (the API allows up to two minutes). The images are base64 data URLs
 * already compressed by the browser; they are only forwarded to the API and never logged.
 */
export async function suggestDesignsAction(_previous: unknown, formData: FormData): Promise<ActionResult<SuggestionsResult>> {
  const idResult = storeIdSchema.safeParse(formData.get("storeId"));
  if (!idResult.success) return fail("Loja inválida.");

  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  const validation = validateSuggestInput({
    prompt: field("prompt"),
    referenceUrl: field("referenceUrl"),
    count: Number(field("count") || 3),
    images: formData.getAll("images").filter((value): value is string => typeof value === "string" && value !== ""),
  });
  if (!validation.ok) return fail("Revise os campos destacados e tente novamente.", { fieldErrors: validation.fieldErrors });

  return withTenant("stores:manage", async ({ tenantId }) => {
    const result = await theme.suggest(tenantId, idResult.data, validation.input);
    return ok({ suggestions: result.suggestions, expiresAt: result.expiresAt, notes: result.notes });
  });
}
