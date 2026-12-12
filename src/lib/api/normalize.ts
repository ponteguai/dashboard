import { ApiError } from "./errors";
import type {
  AdminOverview,
  AdminTenantDetail,
  CredentialMode,
  CredentialStatus,
  DashboardSummary,
  PaymentsMode,
  PlanSource,
  Product,
  SaveCredentialsResult,
  Store,
} from "./types";

/**
 * Store test mode (fields added by a newer API). An API that predates them simply omits the fields: that is read as "no
 * test mode" (`isTest` false, `paymentsMode` none, counts 0). A field that is present but has the wrong shape is a real
 * contract break and throws an `invalid_response` error instead of being papered over.
 */
function invalid(field: string): never {
  throw new ApiError(502, "invalid_response", `The API returned an unexpected value for ${field}`);
}

export function paymentsModeOf(value: unknown): PaymentsMode {
  if (value === undefined) return "none";
  if (value === "test" || value === "live" || value === "none") return value;
  return invalid("paymentsMode");
}

/** `null` while not configured (and when an older API sends nothing). */
export function credentialModeOf(value: unknown): CredentialMode | null {
  if (value === undefined || value === null) return null;
  if (value === "test" || value === "live") return value;
  return invalid("mode");
}

export function testFlagOf(value: unknown): boolean {
  if (value === undefined) return false;
  if (typeof value === "boolean") return value;
  return invalid("isTest");
}

export function countOf(value: unknown, field: string): number {
  if (value === undefined) return 0;
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return value;
  return invalid(field);
}

/** Product brand/tags (added by a newer API): absent means no brand and no tags. */
export function brandOf(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value;
  return invalid("brand");
}

export function tagsOf(value: unknown): string[] {
  if (value === undefined) return [];
  if (Array.isArray(value) && value.every((tag) => typeof tag === "string")) return value as string[];
  return invalid("tags");
}

export const normalizeProduct = (product: Product): Product => ({ ...product, brand: brandOf(product.brand), tags: tagsOf(product.tags) });

export const normalizeStore = <T extends Store>(store: T): T => ({ ...store, paymentsMode: paymentsModeOf(store.paymentsMode) });

/** Orders (detail, status changes) and order summaries (list rows). */
export const normalizeOrder = <T extends { isTest: boolean }>(order: T): T => ({ ...order, isTest: testFlagOf(order.isTest) });

export const normalizeCredentialStatus = (status: CredentialStatus): CredentialStatus => ({ ...status, mode: credentialModeOf(status.mode) });

export const normalizeSaveResult = (result: SaveCredentialsResult): SaveCredentialsResult => ({ ...result, mode: credentialModeOf(result.mode) });

export const normalizeSummary = (summary: DashboardSummary): DashboardSummary => ({
  ...summary,
  orders: { ...summary.orders, testOrders: countOf(summary.orders.testOrders, "orders.testOrders") },
});

export const normalizeAdminOverview = (overview: AdminOverview): AdminOverview => ({
  ...overview,
  orders: { ...overview.orders, testLast7d: countOf(overview.orders.testLast7d, "orders.testLast7d") },
});

export const normalizeAdminTenant = (detail: AdminTenantDetail): AdminTenantDetail => ({
  ...detail,
  // An API before plan grants: the plan is the subscription's when it matches, else the default plan
  plan: { ...detail.plan, source: planSourceOf(detail.plan.source, detail.subscription?.planKey === detail.plan.key ? "subscription" : "default") },
  planGrant: detail.planGrant ?? null,
  testOrders: countOf(detail.testOrders, "testOrders"),
  stores: detail.stores.map((store) => ({
    ...store,
    paymentsMode: paymentsModeOf(store.paymentsMode),
    testOrders: countOf(store.testOrders, "stores.testOrders"),
  })),
});

/** Plan source (added with plan grants): absent means the API predates grants, so `fallback`. */
export function planSourceOf(value: unknown, fallback: PlanSource): PlanSource {
  if (value === undefined) return fallback;
  if (value === "grant" || value === "subscription" || value === "default") return value;
  return invalid("planSource");
}
