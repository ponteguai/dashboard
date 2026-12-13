import { apiFetch, apiFetchPage, apiFetchRaw } from "./client";
import type { CreateCustomerInput, Customer, CustomerErasure, UpdateCustomerInput } from "./types";

export interface ListCustomersParams {
  q?: string;
  limit?: number;
  offset?: number;
}

export const customers = {
  /** A page of customers plus the total matching the filters (`X-Total-Count`, null when missing). */
  list: (tenantId: string, params: ListCustomersParams = {}) => apiFetchPage<Customer>("/customers", { tenantId, query: { ...params } }),

  get: (tenantId: string, customerId: string) => apiFetch<Customer>(`/customers/${customerId}`, { tenantId }),

  create: (tenantId: string, input: CreateCustomerInput) =>
    apiFetch<Customer>("/customers", { method: "POST", tenantId, body: input }),

  update: (tenantId: string, customerId: string, input: UpdateCustomerInput) =>
    apiFetch<Customer>(`/customers/${customerId}`, { method: "PATCH", tenantId, body: input }),

  /**
   * LGPD: the customer's data (`CustomerDataExport`) as an upstream response, to stream through a route handler (the bearer
   * stays on the server). Needs `privacy:manage`; 422 once the data was erased. The export is written to the audit log.
   */
  exportData: (tenantId: string, customerId: string) => apiFetchRaw(`/customers/${customerId}/export`, { tenantId, timeoutMs: 60_000 }),

  /** LGPD: irreversibly erases the personal data; `confirmName` must be the customer's exact name. Needs `privacy:manage`. */
  erase: (tenantId: string, customerId: string, confirmName: string) =>
    apiFetch<CustomerErasure>(`/customers/${customerId}/erase`, { method: "POST", tenantId, body: { confirmName }, timeoutMs: 60_000 }),
};
