import { apiFetch, apiFetchPage } from "./client";
import type { CreateCustomerInput, Customer, UpdateCustomerInput } from "./types";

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
};
