import { apiFetch, apiFetchPage } from "./client";
import type { OrderReview, ReviewSummary } from "./types";

export interface ListReviewsParams {
  storeId?: string;
  orderId?: string;
  rating?: number;
  limit?: number;
  offset?: number;
}

export const reviews = {
  /** A page of reviews, newest first, plus the total matching the filters (`X-Total-Count`, null when missing). */
  list: (tenantId: string, params: ListReviewsParams = {}) => apiFetchPage<OrderReview>("/reviews", { tenantId, query: { ...params } }),

  /** The review of one order, or null when the buyer has not rated it. */
  forOrder: async (tenantId: string, orderId: string): Promise<OrderReview | null> => (await apiFetchPage<OrderReview>("/reviews", { tenantId, query: { orderId, limit: 1 } })).items[0] ?? null,

  summary: (tenantId: string, storeId?: string) => apiFetch<ReviewSummary>("/reviews/summary", { tenantId, query: { storeId } }),
};
