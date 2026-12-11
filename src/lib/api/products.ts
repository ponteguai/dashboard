import { apiFetch, apiFetchPage } from "./client";
import { isApiError } from "./errors";
import { normalizeProduct } from "./normalize";
import type { CatalogFacets, CreateProductInput, Product, UpdateProductInput } from "./types";

export interface ListProductsParams {
  q?: string;
  active?: boolean;
  /** Whole brand, case-insensitive. */
  brand?: string;
  /** Every tag must be on the product (sent as repeated `?tag=`; the API accepts at most 5). */
  tags?: string[];
  limit?: number;
  offset?: number;
}

export const EMPTY_CATALOG_FACETS: CatalogFacets = { brands: [], tags: [] };

export const products = {
  /** A page of products plus the total matching the filters (`X-Total-Count`, null when missing). */
  list: async (tenantId: string, { tags, ...params }: ListProductsParams = {}) => {
    const page = await apiFetchPage<Product>("/products", { tenantId, query: { ...params, tag: tags } });
    return { ...page, items: page.items.map(normalizeProduct) };
  },

  get: async (tenantId: string, productId: string) => normalizeProduct(await apiFetch<Product>(`/products/${productId}`, { tenantId })),

  create: async (tenantId: string, input: CreateProductInput) => normalizeProduct(await apiFetch<Product>("/products", { method: "POST", tenantId, body: input })),

  update: async (tenantId: string, productId: string, input: UpdateProductInput) =>
    normalizeProduct(await apiFetch<Product>(`/products/${productId}`, { method: "PATCH", tenantId, body: input })),

  /** Brands and tags in use (suggestions and filters only). */
  facets: (tenantId: string) => apiFetch<CatalogFacets>("/products/facets", { tenantId }),

  /** Like {@link products.facets}; an API that predates it (reads "facets" as a product id: 400/404) means "no suggestions". */
  facetsOrEmpty: async (tenantId: string): Promise<CatalogFacets> => {
    try {
      return await products.facets(tenantId);
    } catch (error) {
      if (isApiError(error) && (error.status === 400 || error.status === 404)) return EMPTY_CATALOG_FACETS;
      throw error;
    }
  },
};
