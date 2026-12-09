import { apiFetch } from "./client";
import { normalizeCredentialStatus, normalizeSaveResult, normalizeStore } from "./normalize";
import type {
  AdminStoreProduct,
  CredentialStatus,
  PublishProductInput,
  SaveCredentialsResult,
  Store,
  StoreDomain,
  UpdateStoreInput,
} from "./types";

export const stores = {
  list: async (tenantId: string) => (await apiFetch<Store[]>("/stores", { tenantId })).map(normalizeStore),

  get: async (tenantId: string, storeId: string) => normalizeStore(await apiFetch<Store>(`/stores/${storeId}`, { tenantId })),

  create: async (tenantId: string, input: { name: string; slug: string }) => normalizeStore(await apiFetch<Store>("/stores", { method: "POST", tenantId, body: input })),

  update: async (tenantId: string, storeId: string, input: UpdateStoreInput) =>
    normalizeStore(await apiFetch<Store>(`/stores/${storeId}`, { method: "PATCH", tenantId, body: input })),

  // Published catalog
  listProducts: (tenantId: string, storeId: string) => apiFetch<AdminStoreProduct[]>(`/stores/${storeId}/products`, { tenantId }),

  publishProduct: (tenantId: string, storeId: string, productId: string, input: PublishProductInput) =>
    apiFetch<void>(`/stores/${storeId}/products/${productId}`, { method: "PUT", tenantId, body: input }),

  unpublishProduct: (tenantId: string, storeId: string, productId: string) =>
    apiFetch<void>(`/stores/${storeId}/products/${productId}`, { method: "DELETE", tenantId }),

  // Domains
  listDomains: (tenantId: string, storeId: string) => apiFetch<StoreDomain[]>(`/stores/${storeId}/domains`, { tenantId }),

  addDomain: (tenantId: string, storeId: string, hostname: string) =>
    apiFetch<StoreDomain>(`/stores/${storeId}/domains`, { method: "POST", tenantId, body: { hostname } }),

  verifyDomain: (tenantId: string, storeId: string, domainId: string) =>
    apiFetch<StoreDomain>(`/stores/${storeId}/domains/${domainId}/verify`, { method: "POST", tenantId }),

  removeDomain: (tenantId: string, storeId: string, domainId: string) =>
    apiFetch<void>(`/stores/${storeId}/domains/${domainId}`, { method: "DELETE", tenantId }),

  // Payment gateway credentials (the secret key is write-only)
  getPaymentCredentials: async (tenantId: string, storeId: string) =>
    normalizeCredentialStatus(await apiFetch<CredentialStatus>(`/stores/${storeId}/payment-credentials/pagarme`, { tenantId })),

  savePaymentCredentials: async (tenantId: string, storeId: string, input: { secretKey: string; publicKey?: string }) =>
    normalizeSaveResult(await apiFetch<SaveCredentialsResult>(`/stores/${storeId}/payment-credentials/pagarme`, { method: "PUT", tenantId, body: input })),
};
