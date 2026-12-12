"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { theme } from "@/lib/api/theme";
import type { StoreTheme } from "@/lib/api/types";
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
