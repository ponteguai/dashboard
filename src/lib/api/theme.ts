import { apiFetch } from "./client";
import type { StoreTheme, SuggestRequest, SuggestResponse, ThemePreview, ThemeResponse } from "./types";

/** The model can take a while (reading the reference site + generating): allow up to two minutes. */
const SUGGEST_TIMEOUT_MS = 120_000;

export const theme = {
  get: (tenantId: string, storeId: string) => apiFetch<ThemeResponse>(`/stores/${storeId}/theme`, { tenantId }),

  /** `null` restores the default look. */
  save: (tenantId: string, storeId: string, value: StoreTheme | null) =>
    apiFetch<{ theme: StoreTheme | null }>(`/stores/${storeId}/theme`, { method: "PUT", tenantId, body: { theme: value } }),

  /** Signs a 30-minute token that lets the real storefront show an unsaved theme (`?preview=<token>`). */
  preview: (tenantId: string, storeId: string, value: StoreTheme) =>
    apiFetch<ThemePreview>(`/stores/${storeId}/theme/preview`, { method: "POST", tenantId, body: { theme: value } }),

  suggest: (tenantId: string, storeId: string, input: SuggestRequest) =>
    apiFetch<SuggestResponse>(`/stores/${storeId}/theme/suggest`, { method: "POST", tenantId, body: input, timeoutMs: SUGGEST_TIMEOUT_MS }),
};
