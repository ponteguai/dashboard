import { apiFetch } from "./client";
import type { PostalCodeAddress } from "./types";

export const postalCodes = {
  /** Public CEP lookup (not tied to a tenant). `digits`: the 8 digits of the CEP. */
  lookup: (digits: string) => apiFetch<PostalCodeAddress>(`/public/postal-codes/${encodeURIComponent(digits)}`, { timeoutMs: 8_000 }),
};
