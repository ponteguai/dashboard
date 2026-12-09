"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm } from "@/lib/actions/form";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { CONFLICT_MESSAGES } from "@/lib/api/errors";
import { products } from "@/lib/api/products";
import { stores } from "@/lib/api/stores";
import { uuidField } from "@/lib/schemas/common";
import { createProductSchema, publishProductSchema, updateProductSchema } from "@/lib/schemas/products";

const SKU_CONFLICT = { conflict: CONFLICT_MESSAGES.productSku, conflictField: "sku" };

export async function createProductAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(createProductSchema, formData);
  if (!parsed.success) return parsed.failure;
  const { wholesalePriceCents, ...data } = parsed.data;

  return withTenant("catalog:write", async ({ tenantId }) => {
    const product = await products.create(tenantId, { ...data, ...(wholesalePriceCents === null ? {} : { wholesalePriceCents }) });
    revalidatePath("/products");
    return ok({ message: "Produto criado.", redirectTo: `/products/${product.id}` });
  }, SKU_CONFLICT);
}

const idSchema = z.object({ productId: uuidField("Produto") });

export async function updateProductAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const id = parseForm(idSchema, formData);
  if (!id.success) return id.failure;
  const parsed = parseForm(updateProductSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("catalog:write", async ({ tenantId }) => {
    await products.update(tenantId, id.data.productId, parsed.data);
    revalidatePath("/products");
    revalidatePath(`/products/${id.data.productId}`);
    return ok({ message: "Produto salvo." });
  }, SKU_CONFLICT);
}

/** Publishes the product in a store or updates its visibility, price override and position there. */
export async function publishProductAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(publishProductSchema, formData);
  if (!parsed.success) return parsed.failure;
  const { storeId, productId, visible, priceCents, position } = parsed.data;

  return withTenant("catalog:write", async ({ tenantId }) => {
    await stores.publishProduct(tenantId, storeId, productId, { visible, priceCents, position });
    revalidatePath(`/products/${productId}`);
    revalidatePath(`/stores/${storeId}`);
    return ok({ message: "Publicação atualizada." });
  });
}

export async function unpublishProductAction(storeId: string, productId: string): Promise<ActionResult> {
  const ids = z.object({ storeId: z.guid(), productId: z.guid() }).safeParse({ storeId, productId });
  if (!ids.success) return fail("Dados inválidos.");

  return withTenant("catalog:write", async ({ tenantId }) => {
    await stores.unpublishProduct(tenantId, ids.data.storeId, ids.data.productId);
    revalidatePath(`/products/${ids.data.productId}`);
    revalidatePath(`/stores/${ids.data.storeId}`);
    return ok({ message: "Produto removido da loja." });
  });
}
