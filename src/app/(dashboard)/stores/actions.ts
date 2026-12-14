"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm } from "@/lib/actions/form";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { CONFLICT_MESSAGES, DOMAIN_RATE_LIMITED } from "@/lib/api/errors";
import { stores } from "@/lib/api/stores";
import type { SaveCredentialsResult } from "@/lib/api/types";
import { verifyOutcomeMessage } from "@/lib/domain/custom-domains";
import { describeModeChange, type ModeNotice } from "@/lib/domain/test-mode";
import { uuidField } from "@/lib/schemas/common";
import { addDomainSchema, createStoreSchema, externalFrontendSchema, paymentCredentialsSchema, updateBannersSchema, updateStoreSchema } from "@/lib/schemas/stores";

const SLUG_CONFLICT = { conflict: CONFLICT_MESSAGES.storeSlug, conflictField: "slug" };

const storeIdSchema = z.object({ storeId: uuidField("Loja") });
const domainRefSchema = z.object({ storeId: z.guid(), domainId: z.guid() });

function refreshStore(storeId: string) {
  revalidatePath("/stores");
  revalidatePath(`/stores/${storeId}`);
}

export async function createStoreAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(createStoreSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("stores:manage", async ({ tenantId }) => {
    const store = await stores.create(tenantId, parsed.data);
    revalidatePath("/stores");
    return ok({ message: "Loja criada.", redirectTo: `/stores/${store.id}` });
  }, SLUG_CONFLICT);
}

export async function updateStoreAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const id = parseForm(storeIdSchema, formData);
  if (!id.success) return id.failure;
  const parsed = parseForm(updateStoreSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("stores:manage", async ({ tenantId }) => {
    await stores.update(tenantId, id.data.storeId, parsed.data);
    refreshStore(id.data.storeId);
    return ok({ message: "Configurações salvas." });
  }, SLUG_CONFLICT);
}

/** The store's own frontend. `removeDomains` is set by the confirmation dialog: a store with an external frontend cannot keep its custom domains. */
export async function updateExternalFrontendAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const id = parseForm(storeIdSchema, formData);
  if (!id.success) return id.failure;
  const parsed = parseForm(externalFrontendSchema, formData);
  if (!parsed.success) return parsed.failure;
  const removeDomains = formData.get("removeDomains") === "1" && parsed.data.externalFrontendUrl !== null;

  return withTenant("stores:manage", async ({ tenantId }) => {
    let removed = 0;
    if (removeDomains) {
      for (const domain of await stores.listDomains(tenantId, id.data.storeId)) {
        await stores.removeDomain(tenantId, id.data.storeId, domain.id);
        removed += 1;
      }
    }
    await stores.update(tenantId, id.data.storeId, parsed.data);
    refreshStore(id.data.storeId);
    const saved = parsed.data.externalFrontendUrl ? "Front externo salvo." : "Front externo removido: a plataforma volta a exibir a loja.";
    return ok({ message: removed > 0 ? `${saved} ${removed === 1 ? "Domínio removido" : `${removed} domínios removidos`}.` : saved });
  });
}

/** The home banners: the complete list replaces the saved one. */
export async function updateBannersAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const id = parseForm(storeIdSchema, formData);
  if (!id.success) return id.failure;
  const parsed = parseForm(updateBannersSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("stores:manage", async ({ tenantId }) => {
    await stores.update(tenantId, id.data.storeId, { banners: parsed.data.banners });
    refreshStore(id.data.storeId);
    return ok({ message: parsed.data.banners.length === 0 ? "Banners removidos." : "Banners salvos." });
  });
}

export async function addDomainAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const id = parseForm(storeIdSchema, formData);
  if (!id.success) return id.failure;
  const parsed = parseForm(addDomainSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("stores:manage", async ({ tenantId }) => {
    const domain = await stores.addDomain(tenantId, id.data.storeId, parsed.data.hostname);
    refreshStore(id.data.storeId);
    const message =
      domain.status === "active"
        ? "Domínio adicionado e ativo."
        : domain.status === "failed"
          ? verifyOutcomeMessage(domain)
          : "Domínio adicionado. Crie os registros DNS indicados abaixo e clique em “Verificar”.";
    return ok({ message });
  }, { conflict: CONFLICT_MESSAGES.domain, conflictField: "hostname", rateLimited: DOMAIN_RATE_LIMITED });
}

export async function verifyDomainAction(storeId: string, domainId: string): Promise<ActionResult<{ status: string }>> {
  const ids = domainRefSchema.safeParse({ storeId, domainId });
  if (!ids.success) return fail("Dados inválidos.");

  return withTenant("stores:manage", async ({ tenantId }) => {
    const domain = await stores.verifyDomain(tenantId, ids.data.storeId, ids.data.domainId);
    refreshStore(ids.data.storeId);
    return ok({ message: verifyOutcomeMessage(domain), status: domain.status });
  }, { rateLimited: DOMAIN_RATE_LIMITED });
}

export async function removeDomainAction(storeId: string, domainId: string): Promise<ActionResult> {
  const ids = domainRefSchema.safeParse({ storeId, domainId });
  if (!ids.success) return fail("Dados inválidos.");

  return withTenant("stores:manage", async ({ tenantId }) => {
    await stores.removeDomain(tenantId, ids.data.storeId, ids.data.domainId);
    refreshStore(ids.data.storeId);
    return ok({ message: "Domínio removido." });
  });
}

/** Saves the Pagar.me keys. The response (webhook URL/user/password) is returned once and never stored here. */
export async function savePaymentCredentialsAction(_previous: unknown, formData: FormData): Promise<ActionResult<{ webhook: SaveCredentialsResult; modeNotice: ModeNotice | null }>> {
  const id = parseForm(storeIdSchema, formData);
  if (!id.success) return id.failure;
  const parsed = parseForm(paymentCredentialsSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("payments:manage", async ({ tenantId }) => {
    // The mode before the save tells a switch from a first key; not being able to read it must not block saving (undefined = unknown)
    const previousMode = await stores.getPaymentCredentials(tenantId, id.data.storeId).then(
      (status) => status.mode,
      () => undefined,
    );
    const webhook = await stores.savePaymentCredentials(tenantId, id.data.storeId, parsed.data);
    revalidatePath(`/stores/${id.data.storeId}`);
    revalidatePath("/stores");
    return ok({ message: "Credenciais salvas.", webhook, modeNotice: describeModeChange(previousMode, webhook.mode) });
  });
}
