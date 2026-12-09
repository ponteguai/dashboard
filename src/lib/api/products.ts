import { apiFetch, apiFetchPage } from "./client";
import type { CreateProductInput, Product, UpdateProductInput } from "./types";

export interface ListProductsParams {
  q?: string;
  active?: boolean;
  limit?: number;
  offset?: number;
}

export const products = {
  /** A page of products plus the total matching the filters (`X-Total-Count`, null when missing). */
  list: (tenantId: string, params: ListProductsParams = {}) => apiFetchPage<Product>("/products", { tenantId, query: { ...params } }),

  get: (tenantId: string, productId: string) => apiFetch<Product>(`/products/${productId}`, { tenantId }),

  create: (tenantId: string, input: CreateProductInput) => apiFetch<Product>("/products", { method: "POST", tenantId, body: input }),

  update: (tenantId: string, productId: string, input: UpdateProductInput) =>
    apiFetch<Product>(`/products/${productId}`, { method: "PATCH", tenantId, body: input }),
};
