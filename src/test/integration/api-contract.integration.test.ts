/**
 * Live contract test: runs the REAL `src/lib/api/*` modules and Server Actions against a running API, as one ordered
 * scenario. Skipped unless `API_URL` and `TEST_BEARER_TOKEN` (a session token the API accepts) are set.
 * Run with `pnpm test:integration` (see README, "Teste de contrato").
 *
 * Only the Next.js/Clerk runtime is replaced: `auth().getToken()` returns the test token, cookies live in a Map and
 * `revalidatePath`/`redirect`/`notFound` are stubs. Everything else (apiFetch, resource modules, zod schemas, actions,
 * getSession, error mapping) is the production code.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it, vi, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { startFakePagarme, type FakePagarme } from "./fake-pagarme";

const runtime = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  token: undefined as string | undefined,
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ getToken: async () => runtime.token ?? process.env.TEST_BEARER_TOKEN ?? null }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (runtime.cookies.has(name) ? { name, value: runtime.cookies.get(name) } : undefined),
    set: (name: string, value: string) => {
      runtime.cookies.set(name, value);
    },
  }),
  headers: async () => new Headers({ host: "localhost:3000" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => {
  const control = /^NEXT_(REDIRECT|NOT_FOUND)$/;
  return {
    redirect: (to: string) => {
      throw Object.assign(new Error("NEXT_REDIRECT"), { to });
    },
    notFound: () => {
      throw new Error("NEXT_NOT_FOUND");
    },
    unstable_rethrow: (error: unknown) => {
      if (error instanceof Error && control.test(error.message)) throw error;
    },
  };
});

import {
  addDomainAction,
  createStoreAction,
  removeDomainAction,
  savePaymentCredentialsAction,
  updateStoreAction,
  updateExternalFrontendAction,
  verifyDomainAction,
} from "@/app/(dashboard)/stores/actions";
import { createTenantAction } from "@/app/onboarding/actions";
import { previewThemeAction, saveThemeAction } from "@/app/(dashboard)/stores/theme-actions";
import { selectTenantAction } from "@/app/(dashboard)/actions";
import {
  addShipmentAction,
  addShipmentEventAction,
  cancelOrderAction,
  createOrderAction,
  createPaymentLinkAction,
  issueShareLinkAction,
  markOrderPaidAction,
  searchCustomersAction,
  searchProductsAction,
  updateOrderAction,
  updateShipmentAction,
} from "@/app/(dashboard)/orders/actions";
import { createProductAction, publishProductAction, unpublishProductAction, updateProductAction } from "@/app/(dashboard)/products/actions";
import { createCustomerAction, updateCustomerAction } from "@/app/(dashboard)/customers/actions";
import { changeMemberRoleAction, inviteMemberAction, removeMemberAction, revokeInvitationAction } from "@/app/(dashboard)/team/actions";
import { openPortalAction, startCheckoutAction } from "@/app/(dashboard)/settings/billing/actions";
import { createAgentAction, deleteAgentAction, updateAgentAction } from "@/app/(dashboard)/agents/actions";
import { connectChannelAction, createChannelAction, deleteChannelAction } from "@/app/(dashboard)/channels/actions";
import { account, dashboard } from "@/lib/api/account";
import { analytics } from "@/lib/api/analytics";
import { agents, channels, conversations, orderRequests } from "@/lib/api/assistant";
import { billing } from "@/lib/api/billing";
import { customers } from "@/lib/api/customers";
import { ApiError, apiFieldErrors, friendlyError, isApiError } from "@/lib/api/errors";
import { orNotFound } from "@/lib/api/load";
import { orders } from "@/lib/api/orders";
import { products } from "@/lib/api/products";
import { stores } from "@/lib/api/stores";
import { team } from "@/lib/api/team";
import { theme } from "@/lib/api/theme";
import { uploads } from "@/lib/api/uploads";
import { admin } from "@/lib/api/admin";
import { audit } from "@/lib/api/audit";
import { carriers } from "@/lib/api/carriers";
import { createRefundAction } from "@/app/(dashboard)/orders/refund-actions";
import { retryAiJobAction, setTenantSuspensionAction } from "@/app/admin/actions";
import { GET as exportActivityCsv } from "@/app/(dashboard)/activity/export/route";
import { requireAdmin } from "@/lib/auth/admin";
import { classifyAdminProbe } from "@/lib/domain/admin-access";
import { actionLabel, actorDisplay, actorTypeLabel, changeSummary, entityHref, parseAuditFilterForm, toAuditApiFilters } from "@/lib/domain/audit";
import { aiAccess } from "@/lib/api/ai-access";
import { setAiAccessAction } from "@/app/(dashboard)/settings/ai-access/actions";
import { aiAccessState, showsConnectEntry } from "@/lib/domain/ai-access";
import { buildConnectGuide } from "@/lib/domain/ai-connect";
import { checkTrackingCode, eventSource, sortEvents } from "@/lib/domain/carriers";
import { dnsSteps, statusReasonText } from "@/lib/domain/custom-domains";
import { afterAttempt, keyFor, newIdempotencyKey, outcomeOf } from "@/lib/domain/idempotency";
import { canOfferRefund, offersManualRefund, refundSummary } from "@/lib/domain/refunds";
import { describeModeChange } from "@/lib/domain/test-mode";
import { apiFetch } from "@/lib/api/client";
import { AUDIT_ACTION_LABELS } from "@/lib/domain/audit";
import { gmvBars, minutesUntilResolvable } from "@/lib/domain/admin";
import { resolveRefundAction } from "@/app/admin/refund-actions";
import { isTenantSuspended, suspensionInfo } from "@/lib/domain/suspension";
import { requestUploadTicketAction } from "@/app/(dashboard)/stores/upload-actions";
import { putFailureMessage, putFile, type PutResult, type XhrLike } from "@/lib/uploads/xhr";
import type {
  AdminAiJob,
  AiAccess,
  AdminAuditLog,
  AdminDomain,
  AdminFeePeriod,
  AdminOverview,
  AdminPlan,
  AdminRefund,
  AdminResolvedRefund,
  AdminTenantDetail,
  AdminTenantPlanGrants,
  AdminTenantRow,
  AuditLog,
  Carrier,
  CatalogFacets,
  Refund,
  ShipmentEvent,
  StoreTheme,
  ThemePreview,
  ThemeResponse,
  Agent,
  BillingOverview,
  Channel,
  CredentialStatus,
  Customer,
  CustomerDataExport,
  CustomerErasure,
  Conversation,
  OrderRequest,
  DashboardSummary,
  AgentFunnel,
  AdminStoreProduct,
  FeePeriod,
  Invitation,
  Member,
  MeResponse,
  Order,
  OrderDetail,
  OrderSummary,
  Payment,
  Product,
  SaveCredentialsResult,
  Shipment,
  Store,
  StoreDomain,
  Tenant,
} from "@/lib/api/types";
import type { ActionFailure, ActionResult } from "@/lib/actions/result";
import { getSession } from "@/lib/auth/session";
import { TENANT_COOKIE } from "@/lib/auth/tenant";
import { addressLabelText } from "@/lib/domain/address";
import { canOpenPortal, canStartCheckout, PLAN_RESOURCES, usageOf } from "@/lib/domain/billing";
import { allowedShipmentStatuses, canAddShipment, canCancelOrder, canMarkPaid, itemAllocations, orderTotal, unallocatedItems, unitPriceFor } from "@/lib/domain/orders";
import { buildOrderTrackingUrl, storefrontBaseUrl, withPreviewToken } from "@/lib/domain/urls";
import { defaultTheme, effectivePalette, isPreviewExpired, minutesLeft } from "@/lib/domain/theme";
import { buildPageInfo, pageRequest } from "@/lib/domain/pagination";
import { formatMegabytes, isTicketExpired, isUploadOriginAllowed, parseUploadTicket, uploadsConfigFromEnv, type UploadTicket } from "@/lib/domain/uploads";
import {
  adminAiJobSchema,
  aiAccessResponseSchema,
  adminAuditLogSchema,
  adminDomainSchema,
  adminFeePeriodSchema,
  adminOverviewSchema,
  adminPlanSchema,
  adminRefundSchema,
  adminResolvedRefundSchema,
  adminTenantDetailSchema,
  adminTenantPlanGrantsSchema,
  adminTenantRowSchema,
  auditLogSchema,
  carrierSchema,
  refundSchema,
  shipmentEventSchema,
  adminStoreProductSchema,
  catalogFacetsSchema,
  agentSchema,
  billingOverviewSchema,
  channelSchema,
  conversationSchema,
  credentialStatusSchema,
  createdInvitationSchema,
  customerSchema,
  customerDataExportSchema,
  customerErasureSchema,
  dashboardSummarySchema,
  agentFunnelSchema,
  domainSchema,
  feePeriodSchema,
  invitationSchema,
  meSchema,
  memberSchema,
  orderDetailSchema,
  orderRequestSchema,
  orderSchema,
  orderSummarySchema,
  paymentSchema,
  productSchema,
  saveCredentialsSchema,
  shipmentSchema,
  storeSchema,
  storeThemeSchema,
  tenantSchema,
  themePreviewSchema,
  themeResponseSchema,
  uploadTicketSchema,
} from "./contract-schemas";

const enabled = Boolean(process.env.API_URL && process.env.TEST_BEARER_TOKEN);

// ---------------------------------------------------------------- helpers

const fd = (fields: Record<string, string | number | undefined>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) if (value !== undefined) data.set(key, String(value));
  return data;
};

/** Validates a response with its zod schema; the generic forces the schema output to fit the TypeScript type. */
function parse<T>(schema: { parse(value: unknown): T }, value: unknown): T {
  return schema.parse(value);
}

function parseList<T>(schema: { parse(value: unknown): T }, value: unknown): T[] {
  expect(Array.isArray(value), "expected a JSON array").toBe(true);
  return (value as unknown[]).map((entry) => schema.parse(entry));
}

function expectOk<R extends ActionResult<object>>(result: R): Extract<R, { ok: true }> {
  if (!result.ok) {
    const failure = result as ActionFailure;
    throw new Error(`Action failed: ${failure.error} [code=${failure.code}] fields=${JSON.stringify(failure.fieldErrors ?? {})} detail=${failure.detail ?? "-"}`);
  }
  return result as Extract<R, { ok: true }>;
}

function expectFail(result: ActionResult<object>): ActionFailure {
  expect(result.ok, "expected the action to fail").toBe(false);
  return result as ActionFailure;
}

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Expected the API call to fail");
}

const idFrom = (redirectTo: string | undefined) => {
  expect(redirectTo, "redirectTo").toBeTruthy();
  return redirectTo!.split("/").pop()!;
};

const suffix = randomBytes(3).toString("hex");
const tenantId = () => runtime.cookies.get(TENANT_COOKIE)!;

const shipmentForm = (orderId: string, shipment: Shipment, status: Shipment["status"]) =>
  fd({
    orderId,
    shipmentId: shipment.id,
    status,
    carrier: shipment.carrier ?? "",
    trackingCode: shipment.trackingCode ?? "",
    estimatedDeliveryDate: shipment.estimatedDeliveryDate ?? "",
    contactName: shipment.contactName ?? "",
    contactPhone: shipment.contactPhone ?? "",
    notes: shipment.notes ?? "",
  });

const ADDRESS = {
  delivery: "delivery",
  recipientName: "Maria da Silva",
  postalCode: "01310-100",
  street: "Avenida Paulista",
  number: "1578",
  complement: "Apto 42",
  neighborhood: "Bela Vista",
  city: "São Paulo",
  state: "sp",
};

// ---------------------------------------------------------------- scenario

describe.skipIf(!enabled)("API contract (live)", () => {
  // State shared by the ordered steps below
  const s = {} as {
    tenant: Tenant;
    store: Store;
    storeSlug: string;
    product: Product;
    inactiveProduct: Product;
    wholesaleCustomer: Customer;
    order: OrderDetail;
    order2: Order;
    shipments: Shipment[];
    domainsWorked: boolean;
  };

  it("onboarding creates the tenant and selects it (cookie)", async () => {
    const result = await createTenantAction(null, fd({ name: `Contract ${suffix}` }));
    if (!result.ok && /at most \d+ tenants|no máximo \d+ empresas/i.test(`${result.error} ${result.detail ?? ""}`)) {
      throw new Error("The test user already owns the maximum number of tenants: use a fresh user (see README).");
    }
    const ok = expectOk(result);
    expect(ok.redirectTo).toBe("/");
    expect(runtime.cookies.get(TENANT_COOKIE)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("GET /v1/me and the session helper agree on user, tenants, role and permissions", async () => {
    const me = parse<MeResponse>(meSchema, await account.me());
    const mine = me.tenants.find((tenant) => tenant.tenantId === tenantId());
    expect(mine).toMatchObject({ tenantName: `Contract ${suffix}`, role: "owner" });

    const session = await getSession();
    expect(session.tenant.tenantId).toBe(tenantId());
    expect(session.role).toBe("owner");
    expect(session.user.id).toBe(me.user.id);
    expect(session.can("billing:manage") && session.can("team:manage") && session.can("channels:manage")).toBe(true);
    s.tenant = parse<Tenant>(tenantSchema, { id: tenantId(), name: mine!.tenantName, createdAt: new Date().toISOString() });
  });

  it("session: a cookie for a tenant the user does not belong to falls back; selecting one is forbidden", async () => {
    const real = tenantId();
    runtime.cookies.set(TENANT_COOKIE, randomUUID());
    expect((await getSession()).tenant.tenantId).not.toBe(runtime.cookies.get(TENANT_COOKIE));
    runtime.cookies.set(TENANT_COOKIE, real);

    const failure = expectFail(await selectTenantAction(randomUUID()));
    expect(failure.code).toBe("forbidden");
    expect(failure.error).toMatch(/permissão/);
    expect(tenantId()).toBe(real);
    expectOk(await selectTenantAction(real));
  });

  // ------------------------------------------------------------ stores

  it("creates a store and rejects a duplicate slug (409) and an invalid one (400 mapped)", async () => {
    s.storeSlug = `ct-${suffix}`;
    const created = expectOk(await createStoreAction(null, fd({ name: `Loja ${suffix}`, slug: s.storeSlug })));
    const id = idFrom(created.redirectTo);

    s.store = parse<Store>(storeSchema, await stores.get(tenantId(), id));
    expect(s.store).toMatchObject({ name: `Loja ${suffix}`, slug: s.storeSlug, status: "active", externalFrontendUrl: null, allowedOrigins: [], description: null, primaryColor: null, notifyBuyersOnShipment: true, notifyBuyersWhatsappOnOrder: false,     notifyBuyersWhatsappOnShipment: false, notifyBuyersWhatsappOnRefund: false, notifyBuyersWhatsappOnUnpaid: false, handoffAlertPhone: null });

    const duplicate = expectFail(await createStoreAction(null, fd({ name: "Outra", slug: s.storeSlug })));
    expect(duplicate.code).toBe("conflict");
    expect(duplicate.error).toBe("Esse endereço da loja (slug) já está em uso. Escolha outro.");
    expect(duplicate.fieldErrors).toEqual({ slug: duplicate.error });

    const raw = await apiError(stores.create(tenantId(), { name: "x", slug: "!!" }));
    expect(raw.status).toBe(400);
    expect(raw.code).toBe("validation_error");
    expect(friendlyError(raw).message).toMatch(/Dados inválidos|slug/i);
  });

  it("PATCH store settings (profile, brand color, contact, external frontend and extra origins, slug change) and GET one / list", async () => {
    const newSlug = `ct-${suffix}-b`;
    expectOk(
      await updateStoreAction(
        null,
        fd({
          storeId: s.store.id,
          name: `Loja ${suffix} Premium`,
          slug: newSlug,
          status: "active",
          description: "Importados do Paraguai",
          logoUrl: "https://cdn.exemplo.com.br/logo.png",
          primaryColor: "#1A2B3C",
          contactEmail: `Contato-${suffix}@Exemplo.com.br`,
          contactPhone: "+55 11 91234-5678",
          notifyBuyersOnShipment: "on",
          notifyBuyersOnRefund: "on",
        }),
      ),
    );

    const fetched = parse<Store>(storeSchema, await stores.get(tenantId(), s.store.id));
    expect(fetched).toMatchObject({
      name: `Loja ${suffix} Premium`,
      slug: newSlug,
      description: "Importados do Paraguai",
      logoUrl: "https://cdn.exemplo.com.br/logo.png",
      primaryColor: "#1a2b3c",
      contactEmail: `contato-${suffix}@exemplo.com.br`,
      contactPhone: "+55 11 91234-5678",
      externalFrontendUrl: null,
      allowedOrigins: [],
    });
    const listed = parseList<Store>(storeSchema, await stores.list(tenantId()));
    expect(listed.find((store) => store.id === s.store.id)).toEqual(fetched);
    s.store = fetched;
    s.storeSlug = fetched.slug;

    // The external frontend has its own form: a main address and the "also allowed" origins (own action; settings saves never touch them)
    expectOk(
      await updateExternalFrontendAction(
        null,
        fd({
          storeId: s.store.id,
          externalFrontendUrl: "https://Minha-Loja.vercel.app/",
          allowedOrigins: JSON.stringify(["https://Minha-Loja.vercel.app/", "https://teste.minha-loja.vercel.app", "https://teste.minha-loja.vercel.app"]),
        }),
      ),
    );
    expect(await stores.get(tenantId(), s.store.id)).toMatchObject({ externalFrontendUrl: "https://minha-loja.vercel.app", allowedOrigins: ["https://teste.minha-loja.vercel.app"] });
    expectOk(await updateStoreAction(null, fd({ storeId: s.store.id, name: s.store.name, slug: newSlug, status: "active", description: "x", logoUrl: "", primaryColor: "", contactEmail: "", contactPhone: "", notifyBuyersOnShipment: "on", notifyBuyersOnRefund: "on" })));
    expect(await stores.get(tenantId(), s.store.id)).toMatchObject({ externalFrontendUrl: "https://minha-loja.vercel.app", allowedOrigins: ["https://teste.minha-loja.vercel.app"] });
    expectOk(await updateExternalFrontendAction(null, fd({ storeId: s.store.id, externalFrontendUrl: "", allowedOrigins: "[]" })));

    // Clearing optional fields (blank -> null) and the PATCH-with-nothing-to-change rule
    expectOk(await updateStoreAction(null, fd({ storeId: s.store.id, name: s.store.name, slug: newSlug, status: "active", description: "", logoUrl: "", primaryColor: "", contactEmail: "", contactPhone: "", notifyBuyersOnShipment: "on", notifyBuyersOnRefund: "on" })));
    expect(await stores.get(tenantId(), s.store.id)).toMatchObject({ description: null, logoUrl: null, primaryColor: null, contactEmail: null, contactPhone: null, externalFrontendUrl: null, allowedOrigins: [], notifyBuyersOnShipment: true, notifyBuyersOnRefund: true });
  });

  it("notifyBuyersOnShipment: defaults to true, the settings switch turns it off and on (PATCH round trip)", async () => {
    const form = (extra: Record<string, string>) =>
          fd({ storeId: s.store.id, name: s.store.name, slug: s.store.slug, status: "active", description: "", logoUrl: "", primaryColor: "", contactEmail: "", contactPhone: "", allowedOrigins: "[]", notifyBuyersOnRefund: "on", ...extra });

    expect((await stores.get(tenantId(), s.store.id)).notifyBuyersOnShipment).toBe(true);
    expectOk(await updateStoreAction(null, form({}))); // switch off: the checkbox is absent from the form
    const off = parse<Store>(storeSchema, await stores.get(tenantId(), s.store.id));
    expect(off.notifyBuyersOnShipment).toBe(false);
    expect(parseList<Store>(storeSchema, await stores.list(tenantId())).find((store) => store.id === s.store.id)?.notifyBuyersOnShipment).toBe(false);

    // The raw API contract: PATCH accepts the boolean on its own and keeps the rest
    expect((await stores.update(tenantId(), s.store.id, { notifyBuyersOnShipment: true })).notifyBuyersOnShipment).toBe(true);
    expectOk(await updateStoreAction(null, form({ notifyBuyersOnShipment: "on" })));
    expect(await stores.get(tenantId(), s.store.id)).toMatchObject({ notifyBuyersOnShipment: true, name: s.store.name, slug: s.store.slug });

    const invalid = await apiError(stores.update(tenantId(), s.store.id, { notifyBuyersOnShipment: "yes" as unknown as boolean }));
    expect(invalid.status).toBe(400);
  });

  it("WhatsApp buyer notifications: off by default, the settings switches turn each one on and off (PATCH round trip)", async () => {
    const form = (extra: Record<string, string>) =>
      fd({ storeId: s.store.id, name: s.store.name, slug: s.store.slug, status: "active", description: "", logoUrl: "", primaryColor: "", contactEmail: "", contactPhone: "", allowedOrigins: "[]", notifyBuyersOnShipment: "on", notifyBuyersOnRefund: "on", ...extra });

    expect(await stores.get(tenantId(), s.store.id)).toMatchObject({ notifyBuyersWhatsappOnOrder: false, notifyBuyersWhatsappOnShipment: false, notifyBuyersWhatsappOnRefund: false, notifyBuyersWhatsappOnUnpaid: false, handoffAlertPhone: null });
    expectOk(await updateStoreAction(null, form({ notifyBuyersWhatsappOnOrder: "on", notifyBuyersWhatsappOnRefund: "on", notifyBuyersWhatsappOnUnpaid: "on", handoffAlertPhone: "+55 45 98888-7777" })));
    expect(parse<Store>(storeSchema, await stores.get(tenantId(), s.store.id))).toMatchObject({ notifyBuyersWhatsappOnOrder: true, notifyBuyersWhatsappOnShipment: false, notifyBuyersWhatsappOnRefund: true, notifyBuyersWhatsappOnUnpaid: true, handoffAlertPhone: "+55 45 98888-7777" });
    expectOk(await updateStoreAction(null, form({})));
    expect(await stores.get(tenantId(), s.store.id)).toMatchObject({ notifyBuyersWhatsappOnOrder: false, notifyBuyersWhatsappOnShipment: false, notifyBuyersWhatsappOnRefund: false, notifyBuyersWhatsappOnUnpaid: false, handoffAlertPhone: null });
    expect((await stores.update(tenantId(), s.store.id, { notifyBuyersWhatsappOnShipment: true })).notifyBuyersWhatsappOnShipment).toBe(true);
    expect((await stores.update(tenantId(), s.store.id, { notifyBuyersWhatsappOnShipment: false })).notifyBuyersWhatsappOnShipment).toBe(false);
  });

  it("GET /stores/:id maps 404 and malformed ids; orNotFound turns both into the 404 page", async () => {
    const missing = await apiError(stores.get(tenantId(), randomUUID()));
    expect(missing).toMatchObject({ status: 404, code: "not_found" });
    expect(friendlyError(missing).message).toBe("Registro não encontrado.");
    const malformed = await apiError(stores.get(tenantId(), "not-a-uuid"));
    expect(malformed).toMatchObject({ status: 400, code: "validation_error" });
    await expect(orNotFound(stores.get(tenantId(), randomUUID()))).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(orNotFound(stores.get(tenantId(), "not-a-uuid"))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  // ------------------------------------------------------------ products

  it("creates a product, rejects a duplicate sku (409), edits it and lists with q/active filters", async () => {
    const sku = `SKU-${suffix}`.toUpperCase();
    const created = expectOk(
      await createProductAction(
        null,
        fd({ sku, name: `Camiseta ${suffix}`, description: "Algodão", brand: `Marca  ${suffix}`, tags: "Masculino, amadeirado, masculino", retailPriceCents: 10000, wholesalePriceCents: 8000, imageUrls: JSON.stringify(["https://cdn.exemplo.com.br/a.png"]) }),
      ),
    );
    s.product = parse<Product>(productSchema, await products.get(tenantId(), idFrom(created.redirectTo)));
    expect(s.product).toMatchObject({ sku, brand: `Marca ${suffix}`, tags: ["masculino", "amadeirado"], retailPriceCents: 10000, wholesalePriceCents: 8000, active: true, imageUrls: ["https://cdn.exemplo.com.br/a.png"] });

    const duplicate = expectFail(await createProductAction(null, fd({ sku, name: "Outra", retailPriceCents: 1, imageUrls: "[]" })));
    expect(duplicate.code).toBe("conflict");
    expect(duplicate.error).toBe("Já existe um produto com esse SKU.");
    expect(duplicate.fieldErrors).toEqual({ sku: duplicate.error });

    expectOk(
      await updateProductAction(
        null,
        fd({ productId: s.product.id, sku, name: `Camiseta ${suffix} v2`, description: "", brand: `Marca ${suffix}`, tags: "masculino", retailPriceCents: 10000, wholesalePriceCents: 8000, imageUrls: "[]", active: "on" }),
      ),
    );
    s.product = parse<Product>(productSchema, await products.get(tenantId(), s.product.id));
    expect(s.product).toMatchObject({ name: `Camiseta ${suffix} v2`, description: null, brand: `Marca ${suffix}`, tags: ["masculino"], imageUrls: [] });

    const second = expectOk(await createProductAction(null, fd({ sku: `${sku}-B`, name: `Inativo ${suffix}`, retailPriceCents: 500, imageUrls: "[]" })));
    s.inactiveProduct = parse<Product>(productSchema, await products.get(tenantId(), idFrom(second.redirectTo)));
    expect(s.inactiveProduct.wholesalePriceCents).toBeNull();
    expectOk(await updateProductAction(null, fd({ productId: s.inactiveProduct.id, sku: s.inactiveProduct.sku, name: s.inactiveProduct.name, retailPriceCents: 500, imageUrls: "[]" })));
    expect((await products.get(tenantId(), s.inactiveProduct.id)).active).toBe(false);

    const bySearchPage = await products.list(tenantId(), { q: suffix });
    const bySearch = parseList<Product>(productSchema, bySearchPage.items);
    expect(bySearch.map((product) => product.id).sort()).toEqual([s.product.id, s.inactiveProduct.id].sort());
    expect(bySearchPage.total).toBe(2);
    const activePage = await products.list(tenantId(), { q: suffix, active: true });
    expect(parseList<Product>(productSchema, activePage.items).map((product) => product.id)).toEqual([s.product.id]);
    expect(activePage.total).toBe(1);
    const inactivePage = await products.list(tenantId(), { q: suffix, active: false });
    expect(parseList<Product>(productSchema, inactivePage.items).map((product) => product.id)).toEqual([s.inactiveProduct.id]);
    expect(inactivePage.total).toBe(1);
    expect(await products.list(tenantId(), { q: `nao-existe-${suffix}` })).toEqual({ items: [], total: 0 });
    // X-Total-Count ignores limit/offset: one row per page, still 2 matching
    const firstOnly = await products.list(tenantId(), { q: suffix, limit: 1, offset: 0 });
    expect(firstOnly.items).toHaveLength(1);
    expect(firstOnly.total).toBe(2);
    const secondOnly = await products.list(tenantId(), { q: suffix, limit: 1, offset: 1 });
    expect(secondOnly.items).toHaveLength(1);
    expect(secondOnly.items[0]!.id).not.toBe(firstOnly.items[0]!.id);
    expect(secondOnly.total).toBe(2);
    const pastEnd = await products.list(tenantId(), { q: suffix, limit: 1, offset: 5 });
    expect(pastEnd).toEqual({ items: [], total: 2 });

    // The same numbers drive the screen's pagination ("Mostrando X–Y de N", exact next/prev)
    const request = pageRequest("2", "10");
    const shown = buildPageInfo(request, await products.list(tenantId(), { q: suffix, limit: request.fetchLimit, offset: request.offset }));
    expect(shown.rows).toEqual([]);
    expect(shown.info).toMatchObject({ outOfRange: true, total: 2, totalPages: 1, hasNext: false });
    const firstPage = pageRequest("1", "10");
    expect(buildPageInfo(firstPage, await products.list(tenantId(), { q: suffix, limit: firstPage.fetchLimit, offset: firstPage.offset })).info).toMatchObject({ from: 1, to: 2, total: 2, totalPages: 1, hasNext: false });

    // The order form's product typeahead only offers active products
    expect((await searchProductsAction(suffix)).map((option) => option.id)).toEqual([s.product.id]);

    // Brand (whole, any case) and tag filters, q over the brand, and the facets behind the form suggestions
    const ids = async (params: Parameters<typeof products.list>[1]) => parseList<Product>(productSchema, (await products.list(tenantId(), params)).items).map((product) => product.id);
    expect(await ids({ brand: `MARCA ${suffix}` })).toEqual([s.product.id]);
    expect(await ids({ q: suffix, tags: ["masculino"] })).toEqual([s.product.id]);
    expect(await ids({ q: suffix, tags: ["masculino", "amadeirado"] })).toEqual([]);
    expect(await ids({ q: `marca ${suffix}` })).toEqual([s.product.id]);
    expect(s.inactiveProduct).toMatchObject({ brand: null, tags: [] });
    const facets = parse<CatalogFacets>(catalogFacetsSchema, await products.facets(tenantId()));
    expect(facets.brands).toContainEqual({ name: `Marca ${suffix}`, productCount: 1 });
    expect(facets.tags.map((tag) => tag.name)).toContain("masculino");
    expect(facets.tags.map((tag) => tag.name)).not.toContain("amadeirado");
  });

  it("publishes the product to the store (visible, price override, position) and unpublishes it", async () => {
    expectOk(await publishProductAction(null, fd({ storeId: s.store.id, productId: s.product.id, visible: "on", priceCents: 9500, position: 3 })));
    let published = parseList<AdminStoreProduct>(adminStoreProductSchema, await stores.listProducts(tenantId(), s.store.id));
    expect(published).toEqual([expect.objectContaining({ productId: s.product.id, visible: true, priceCents: 9500, effectivePriceCents: 9500, position: 3, productActive: true })]);

    // Hide it and clear the override (a blank price means "use the retail price")
    expectOk(await publishProductAction(null, fd({ storeId: s.store.id, productId: s.product.id, priceCents: "", position: 3 })));
    published = parseList<AdminStoreProduct>(adminStoreProductSchema, await stores.listProducts(tenantId(), s.store.id));
    expect(published[0]).toMatchObject({ visible: false, priceCents: null, effectivePriceCents: 10000 });

    expectOk(await unpublishProductAction(s.store.id, s.product.id));
    expect(await stores.listProducts(tenantId(), s.store.id)).toEqual([]);
    const again = expectFail(await unpublishProductAction(s.store.id, s.product.id));
    expect(again.code).toBe("not_found");
    expectOk(await publishProductAction(null, fd({ storeId: s.store.id, productId: s.product.id, visible: "on", priceCents: "", position: 0 })));
  });

  // ------------------------------------------------------------ customers

  it("creates and edits customers, lists with q and rejects bad input (400 mapped)", async () => {
    const created = expectOk(await createCustomerAction(null, fd({ name: `Ana ${suffix}`, phone: "+55 11 91234-5678", email: `ANA-${suffix}@Exemplo.com`, kind: "wholesale" })));
    s.wholesaleCustomer = parse<Customer>(customerSchema, await customers.get(tenantId(), idFrom(created.redirectTo)));
    expect(s.wholesaleCustomer).toMatchObject({ name: `Ana ${suffix}`, kind: "wholesale", email: `ana-${suffix}@exemplo.com`, phone: "+55 11 91234-5678" });

    expectOk(await updateCustomerAction(null, fd({ customerId: s.wholesaleCustomer.id, name: `Ana ${suffix} Souza`, phone: "", email: s.wholesaleCustomer.email ?? "", kind: "wholesale" })));
    s.wholesaleCustomer = parse<Customer>(customerSchema, await customers.get(tenantId(), s.wholesaleCustomer.id));
    expect(s.wholesaleCustomer).toMatchObject({ name: `Ana ${suffix} Souza`, phone: null });

    const listedPage = await customers.list(tenantId(), { q: suffix });
    expect(parseList<Customer>(customerSchema, listedPage.items).map((customer) => customer.id)).toEqual([s.wholesaleCustomer.id]);
    expect(listedPage.total).toBe(1);
    expect((await searchCustomersAction(suffix)).map((option) => option.id)).toEqual([s.wholesaleCustomer.id]);
    expect(await customers.list(tenantId(), { q: `nope-${suffix}` })).toEqual({ items: [], total: 0 });

    const bad = await apiError(customers.create(tenantId(), { name: "Beto", email: "not-an-email" }));
    expect(bad).toMatchObject({ status: 400, code: "validation_error" });
    expect((await apiError(customers.get(tenantId(), randomUUID()))).status).toBe(404);
  });

  it("exports and erases a customer's personal data (LGPD): wrong name refused, then anonymized and read-only", async () => {
    const name = `Titular LGPD ${suffix}`;
    const created = await customers.create(tenantId(), { name, phone: "+55 11 98888-7777", email: `titular-${suffix}@exemplo.com` });

    const exported = await customers.exportData(tenantId(), created.id);
    expect(exported.headers.get("content-disposition")).toBe(`attachment; filename="dados-cliente-${created.id.slice(0, 8)}.json"`);
    const data = parse<CustomerDataExport>(customerDataExportSchema, await exported.json());
    expect(data.customer).toMatchObject({ id: created.id, name, email: `titular-${suffix}@exemplo.com` });

    expect(await apiError(customers.erase(tenantId(), created.id, "Outro nome"))).toMatchObject({ status: 400, code: "validation_error" });
    expect((await customers.get(tenantId(), created.id)).erasedAt).toBeNull();

    const erasure = parse<CustomerErasure>(customerErasureSchema, await customers.erase(tenantId(), created.id, name));
    expect(erasure).toMatchObject({ customerId: created.id, erased: { orders: 0, conversations: 0, messages: 0 } });
    expect(parse<Customer>(customerSchema, await customers.get(tenantId(), created.id))).toMatchObject({ name: "Cliente removido", phone: null, email: null, erasedAt: erasure.erasedAt });

    expect(await apiError(customers.exportData(tenantId(), created.id))).toMatchObject({ status: 422, code: "business_rule_violation" });
    expect(await apiError(customers.erase(tenantId(), created.id, "Cliente removido"))).toMatchObject({ status: 422, code: "business_rule_violation" });
    expect(await apiError(customers.update(tenantId(), created.id, { name: "Voltei" }))).toMatchObject({ status: 422, code: "business_rule_violation" });
  });

  // ------------------------------------------------------------ orders

  it("creates an order with catalog + off-catalog items and a delivery address; prices come from the catalog", async () => {
    const created = expectOk(
      await createOrderAction(
        null,
        fd({
          storeId: s.store.id,
          customerId: s.wholesaleCustomer.id,
          items: JSON.stringify([{ productId: s.product.id, quantity: 2 }, { description: "Frete extra", unitPriceCents: 1500, quantity: 1 }]),
          notes: "Primeiro pedido",
          ...ADDRESS,
        }),
      ),
    );
    const detail = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), idFrom(created.redirectTo)));
    s.order = detail;

    expect(detail.status).toBe("pending_payment");
    expect(detail.paidAt).toBeNull();
    expect(detail.notes).toBe("Primeiro pedido");
    expect(detail.shippingAddress).toEqual({ recipientName: "Maria da Silva", postalCode: "01310100", street: "Avenida Paulista", number: "1578", complement: "Apto 42", neighborhood: "Bela Vista", city: "São Paulo", state: "SP" });
    expect(addressLabelText(detail.shippingAddress!)).toContain("CEP 01310-100");

    const catalogLine = detail.items.find((item) => item.productId === s.product.id)!;
    expect(catalogLine).toMatchObject({ description: s.product.name, quantity: 2, unitPriceCents: unitPriceFor(s.product, "wholesale") });
    expect(catalogLine.unitPriceCents).toBe(8000);
    const custom = detail.items.find((item) => item.productId === null)!;
    expect(custom).toMatchObject({ description: "Frete extra", quantity: 1, unitPriceCents: 1500 });
    expect(detail.totalCents).toBe(orderTotal(detail.items));
    expect(detail.totalCents).toBe(17500);
    // Items keep the order they were entered in
    expect(detail.items.map((item) => item.description)).toEqual([s.product.name, "Frete extra"]);

    // Enriched response: no extra lookups needed
    expect(detail.customer).toEqual({ id: s.wholesaleCustomer.id, name: s.wholesaleCustomer.name, phone: null, email: s.wholesaleCustomer.email, kind: "wholesale" });
    expect(detail.store).toEqual({ id: s.store.id, name: s.store.name, slug: s.store.slug });

    // UI helpers agree with the API state
    expect(canMarkPaid(detail)).toBe(true);
    expect(canCancelOrder(detail)).toBe(true);
    expect(canAddShipment(detail)).toBe(false);
  });

  it("validates the delivery address in the dashboard AND maps the API's own field errors", async () => {
    const local = expectFail(
      await createOrderAction(null, fd({ storeId: s.store.id, customerId: s.wholesaleCustomer.id, items: JSON.stringify([{ description: "X", unitPriceCents: 100, quantity: 1 }]), ...ADDRESS, postalCode: "123", state: "ZZ" })),
    );
    expect(local.fieldErrors).toMatchObject({ postalCode: "CEP: informe os 8 dígitos.", state: "UF: escolha um estado brasileiro." });

    const raw = await apiError(
      orders.create(tenantId(), {
        storeId: s.store.id,
        customerId: s.wholesaleCustomer.id,
        items: [{ description: "X", unitPriceCents: 100, quantity: 1 }],
        shippingAddress: { recipientName: "Maria", postalCode: "123", street: "Rua A", number: "1", complement: null, neighborhood: "Centro", city: "São Paulo", state: "SP" },
      }),
    );
    expect(raw).toMatchObject({ status: 400, code: "validation_error" });
    expect(apiFieldErrors(raw.message)).toEqual({ postalCode: "CEP: informe os 8 dígitos." });
    expect(friendlyError(raw).message).toBe("Endereço de entrega inválido. Revise os campos destacados.");

    const empty = await apiError(orders.create(tenantId(), { storeId: s.store.id, customerId: s.wholesaleCustomer.id, items: [] }));
    expect(empty.status).toBe(400);
    expect((await apiError(orders.create(tenantId(), { storeId: s.store.id, customerId: randomUUID(), items: [{ description: "X", unitPriceCents: 1, quantity: 1 }] }))).status).toBe(404);
  });

  it("lists orders with every filter and pagination (summary shape)", async () => {
    const reference = s.order.id.slice(0, 8);
    const base = { limit: 100 };
    const allPage = await orders.list(tenantId(), { ...base });
    const all = parseList<OrderSummary>(orderSummarySchema, allPage.items);
    expect(all).toEqual([expect.objectContaining({ id: s.order.id, storeName: s.store.name, customerName: s.wholesaleCustomer.name, status: "pending_payment", totalCents: 17500, paidAt: null })]);
    expect(allPage.total).toBe(1);

    // X-Total-Count follows every filter (and is 0 for an empty result), never the page size
    const only = (filter: Parameters<typeof orders.list>[1]) => orders.list(tenantId(), filter);
    expect(await only({ status: "pending_payment" })).toMatchObject({ total: 1, items: [expect.anything()] });
    expect(await only({ status: "completed" })).toEqual({ items: [], total: 0 });
    expect(await only({ storeId: s.store.id })).toMatchObject({ total: 1, items: [expect.anything()] });
    expect(await only({ storeId: randomUUID() })).toEqual({ items: [], total: 0 });
    expect(await only({ customerId: s.wholesaleCustomer.id })).toMatchObject({ total: 1, items: [expect.anything()] });
    expect(await only({ q: reference })).toMatchObject({ total: 1, items: [expect.anything()] });
    expect(await only({ q: reference.toLowerCase() })).toMatchObject({ total: 1, items: [expect.anything()] });
    expect(await only({ q: `Ana ${suffix}` })).toMatchObject({ total: 1, items: [expect.anything()] });
    expect(await only({ q: "zzzz-nao-existe" })).toEqual({ items: [], total: 0 });
    expect(await only({ limit: 1, offset: 1 })).toEqual({ items: [], total: 1 });

    const badStatus = await apiError(orders.list(tenantId(), { status: "weird" as never }));
    expect(badStatus).toMatchObject({ status: 400, code: "validation_error" });

    // The test filter: staff-created orders are always live, so `only` is empty and `exclude` equals `all`
    expect(all.every((order) => order.isTest === false)).toBe(true);
    expect(await only({ test: "exclude" })).toMatchObject({ total: 1, items: [expect.objectContaining({ id: s.order.id, isTest: false })] });
    expect(await only({ test: "only" })).toEqual({ items: [], total: 0 });
    expect((await apiError(apiFetch<unknown>("/orders", { tenantId: tenantId(), query: { test: "bogus" } }))).status).toBe(400);
  });

  it("PATCH /orders/:id edits address and notes; null clears; empty body is rejected", async () => {
    expectOk(await updateOrderAction(null, fd({ orderId: s.order.id, notes: "Ligar antes", ...ADDRESS, recipientName: "João Souza", postalCode: "20040-020", street: "Rua da Assembleia", number: "10", complement: "", neighborhood: "Centro", city: "Rio de Janeiro", state: "RJ" })));
    let current = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), s.order.id));
    expect(current.shippingAddress).toEqual({ recipientName: "João Souza", postalCode: "20040020", street: "Rua da Assembleia", number: "10", complement: null, neighborhood: "Centro", city: "Rio de Janeiro", state: "RJ" });
    expect(current.notes).toBe("Ligar antes");

    // Pickup clears the address and a blank note clears the notes
    expectOk(await updateOrderAction(null, fd({ orderId: s.order.id, notes: "", delivery: "pickup" })));
    current = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), s.order.id));
    expect(current.shippingAddress).toBeNull();
    expect(current.notes).toBeNull();

    // Back to a delivery address for the rest of the scenario
    expectOk(await updateOrderAction(null, fd({ orderId: s.order.id, notes: "Entregar de manhã", ...ADDRESS })));
    s.order = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), s.order.id));
    expect(s.order.shippingAddress?.recipientName).toBe("Maria da Silva");
    expect(s.order.notes).toBe("Entregar de manhã");
    expect(s.order.updatedAt >= current.updatedAt).toBe(true);

    expect((await apiError(orders.update(tenantId(), s.order.id, {}))).status).toBe(400);
    expect((await apiError(orders.update(tenantId(), randomUUID(), { notes: "x" }))).status).toBe(404);
  });

  it("marks the order paid (and maps the second attempt)", async () => {
    expectOk(await markOrderPaidAction(s.order.id));
    const paid = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), s.order.id));
    expect(paid.status).toBe("paid");
    expect(paid.paidAt).not.toBeNull();
    expect(canMarkPaid(paid)).toBe(false);
    expect(canAddShipment(paid)).toBe(true);
    s.order = paid;

    const again = expectFail(await markOrderPaidAction(s.order.id));
    expect(again.code).toBe("business_rule_violation");
    expect(again.error).toBe("Só pedidos aguardando pagamento podem ser marcados como pagos.");
  });

  it("adds TWO shipments with different carriers allocating every item; over-allocation is rejected (mapped)", async () => {
    const [catalogLine, customLine] = [s.order.items.find((i) => i.productId)!, s.order.items.find((i) => !i.productId)!];

    expectOk(
      await addShipmentAction(
        null,
        fd({
          orderId: s.order.id,
          items: JSON.stringify([{ orderItemId: catalogLine.id, quantity: 1 }, { orderItemId: customLine.id, quantity: 1 }]),
          carrier: "Correios",
          trackingCode: "BR123456789BR",
          estimatedDeliveryDate: "2026-12-24",
          contactName: s.order.shippingAddress!.recipientName,
          contactPhone: "+55 11 91234-5678",
          notes: "Frágil",
        }),
      ),
    );
    let current = parse<Order>(orderSchema, await orders.get(tenantId(), s.order.id));
    expect(current.status).toBe("in_fulfillment");
    expect(current.shipments).toHaveLength(1);
    expect(current.shipments[0]).toMatchObject({ status: "pending", carrier: "Correios", trackingCode: "BR123456789BR", estimatedDeliveryDate: "2026-12-24", contactName: "Maria da Silva", notes: "Frágil" });
    expect(current.shipments[0]!.items.map((item) => item.orderItemId)).toEqual([catalogLine.id, customLine.id]); // same order as the order items
    expect(itemAllocations(current).map((entry) => [entry.allocated, entry.remaining])).toEqual([[1, 1], [1, 0]]);
    expect(canAddShipment(current)).toBe(true);

    expectOk(await addShipmentAction(null, fd({ orderId: s.order.id, items: JSON.stringify([{ orderItemId: catalogLine.id, quantity: 1 }]), carrier: "Jadlog", trackingCode: "10000000001234" })));
    current = parse<Order>(orderSchema, await orders.get(tenantId(), s.order.id));
    expect(current.shipments.map((shipment) => shipment.carrier)).toEqual(["Correios", "Jadlog"]);
    expect(unallocatedItems(current)).toEqual([]);
    expect(canAddShipment(current)).toBe(false);
    expect(canCancelOrder(current)).toBe(true); // both still pending

    const over = expectFail(await addShipmentAction(null, fd({ orderId: s.order.id, items: JSON.stringify([{ orderItemId: catalogLine.id, quantity: 1 }]) })));
    expect(over.code).toBe("business_rule_violation");
    expect(over.error).toMatch(/Quantidade acima do disponível/);
    s.shipments = current.shipments;
  });

  it("walks both shipments through the state machine; the order ends completed", async () => {
    const [first, second] = s.shipments as [Shipment, Shipment];

    // Our transition table matches the API: an unreachable status is rejected, a listed one accepted
    expect(allowedShipmentStatuses("pending")).not.toContain("delivered");
    const skipped = expectFail(await updateShipmentAction(null, shipmentForm(s.order.id, first, "delivered")));
    expect(skipped.code).toBe("business_rule_violation");
    expect(skipped.error).toBe("Essa mudança de status do envio não é permitida.");

    // Posting needs a carrier: clear it and expect the mapped message
    const noCarrier = expectFail(await updateShipmentAction(null, fd({ orderId: s.order.id, shipmentId: second.id, status: "posted", carrier: "" })));
    expect(noCarrier.error).toBe("Informe a transportadora antes de marcar o envio como postado.");
    // ...the failed attempt must not have changed anything
    expect((await orders.get(tenantId(), s.order.id)).shipments.find((shipment) => shipment.id === second.id)?.carrier).toBe("Jadlog");

    const step = async (shipment: Shipment, status: Shipment["status"]) => {
      expect(allowedShipmentStatuses(shipment.status)).toContain(status);
      expectOk(await updateShipmentAction(null, shipmentForm(s.order.id, shipment, status)));
      const updated = parse<Shipment>(shipmentSchema, (await orders.get(tenantId(), s.order.id)).shipments.find((candidate) => candidate.id === shipment.id));
      expect(updated.status).toBe(status);
      return updated;
    };

    let a = await step(first, "posted");
    a = await step(a, "in_transit");
    const b = await step(second, "posted");
    expect((await orders.get(tenantId(), s.order.id)).status).toBe("in_fulfillment");
    expect(canCancelOrder(await orders.get(tenantId(), s.order.id))).toBe(false);
    await step(b, "delivered"); // posted -> delivered is allowed directly
    expect((await orders.get(tenantId(), s.order.id)).status).toBe("in_fulfillment"); // the other one is still moving
    a = await step(a, "delivered");

    const done = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), s.order.id));
    expect(done.status).toBe("completed");
    expect(done.shipments.every((shipment) => shipment.status === "delivered")).toBe(true);
    expect(canCancelOrder(done)).toBe(false);
    s.order = done;

    const locked = expectFail(await updateShipmentAction(null, shipmentForm(s.order.id, a, "cancelled")));
    expect(locked.error).toBe("Envios entregues ou cancelados não podem mais ser alterados.");
    expect(expectFail(await updateOrderAction(null, fd({ orderId: s.order.id, notes: "tarde demais", delivery: "pickup" }))).error).toBe("O pedido já está cancelado ou concluído.");
    expect(expectFail(await cancelOrderAction(s.order.id)).code).toBe("business_rule_violation");
  });

  it("issues a customer share link (token once) and builds the tracking URL", async () => {
    process.env.NEXT_PUBLIC_STOREFRONT_URL = "https://vitrine.test";
    delete process.env.NEXT_PUBLIC_STOREFRONT_ORDER_PATH;
    const first = expectOk(await issueShareLinkAction(s.order.id));
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(first.url).toBe(`https://vitrine.test/${s.store.slug}/pedido/${first.token}`);
    expect(first.url).toBe(buildOrderTrackingUrl({ token: first.token, storeSlug: s.store.slug }, { storefrontUrl: "https://vitrine.test" }));

    const second = expectOk(await issueShareLinkAction(s.order.id));
    expect(second.token).not.toBe(first.token); // rotates every time
    expect((await apiError(orders.createShareLink(tenantId(), randomUUID()))).status).toBe(404);
  });

  // ------------------------------------------------------------ cancel flow + payments

  it("second order: payments list is empty, a payment link needs credentials (mapped), then cancel", async () => {
    const created = expectOk(await createOrderAction(null, fd({ storeId: s.store.id, customerId: s.wholesaleCustomer.id, items: JSON.stringify([{ description: "Item avulso", unitPriceCents: 999, quantity: 3 }]) })));
    s.order2 = parse<Order>(orderSchema, await orders.get(tenantId(), idFrom(created.redirectTo)));
    expect(s.order2).toMatchObject({ status: "pending_payment", totalCents: 2997, shippingAddress: null, notes: null });

    expect(parseList<Payment>(paymentSchema, await orders.listPayments(tenantId(), s.order2.id))).toEqual([]);

    const link = expectFail(await createPaymentLinkAction(null, fd({ orderId: s.order2.id, acceptedMethods: JSON.stringify(["pix"]), maxInstallments: 1 })));
    expect(link.code).toBe("business_rule_violation");
    expect(link.error).toMatch(/credenciais do Pagar\.me/);

    // Pagination across the two orders: the total stays 2 on every page
    const page1 = await orders.list(tenantId(), { limit: 1, offset: 0 });
    const page2 = await orders.list(tenantId(), { limit: 1, offset: 1 });
    expect(page1.items).toHaveLength(1);
    expect(page2.items).toHaveLength(1);
    expect(page1.total).toBe(2);
    expect(page2.total).toBe(2);
    expect(page1.items[0]!.id).not.toBe(page2.items[0]!.id);
    expect([page1.items[0]!.id, page2.items[0]!.id].sort()).toEqual([s.order.id, s.order2.id].sort());
    const screen = pageRequest("2", "10");
    expect(buildPageInfo(pageRequest("1", "10"), await orders.list(tenantId(), { limit: pageRequest("1", "10").fetchLimit })).info).toMatchObject({ from: 1, to: 2, total: 2, totalPages: 1, hasNext: false });
    expect(screen.offset).toBe(10);

    expectOk(await cancelOrderAction(s.order2.id));
    const cancelled = parse<Order>(orderSchema, await orders.get(tenantId(), s.order2.id));
    expect(cancelled.status).toBe("cancelled");
    expect(canCancelOrder(cancelled)).toBe(false);
    expect(expectFail(await cancelOrderAction(s.order2.id)).error).toBe("O pedido já está cancelado ou concluído.");
    expect(expectFail(await markOrderPaidAction(s.order2.id)).code).toBe("business_rule_violation");
    expect(expectFail(await updateOrderAction(null, fd({ orderId: s.order2.id, notes: "x", delivery: "pickup" }))).code).toBe("business_rule_violation");
    const cancelledPage = await orders.list(tenantId(), { status: "cancelled" });
    expect(cancelledPage.items.map((order) => order.id)).toEqual([s.order2.id]);
    expect(cancelledPage.total).toBe(1);
    expect(await orders.listPayments(tenantId(), s.order.id)).toEqual([]);
  });

  // ------------------------------------------------------------ domains

  it("store domains (Vercel contract): add / list / verify / remove; DNS instructions, statusReason and error mapping", async () => {
    const hostname = `shop-${suffix}.exemplo.com.br`;

    // The API rejects hostnames the dashboard form would not send; the error maps to the hostname field text
    const invalid = await apiError(stores.addDomain(tenantId(), s.store.id, "localhost"));
    expect([400, 422]).toContain(invalid.status);
    expect(friendlyError(invalid).message).not.toMatch(/erro inesperado/i);
    expect(apiFieldErrors(invalid.message)?.hostname).toMatch(/Domínio inválido|domínio público|Informe só o domínio/);

    const added = await addDomainAction(null, fd({ storeId: s.store.id, hostname: `HTTPS://${hostname.toUpperCase()}/` }));
    s.domainsWorked = added.ok;

    if (!added.ok) {
      // Production without Vercel configured: 422 "not enabled on this deployment" (or Vercel unreachable: 502)
      expect(["business_rule_violation", "gateway_error", "validation_error", "rate_limited"]).toContain(added.code);
      expect(added.error.length).toBeGreaterThan(5);
      expect(added.error).not.toMatch(/erro inesperado/i);
      expect(await stores.listDomains(tenantId(), s.store.id)).toEqual([]);
      return;
    }

    const listed = parseList<StoreDomain>(domainSchema, await stores.listDomains(tenantId(), s.store.id));
    expect(listed).toHaveLength(1);
    const pending = listed[0]!;
    expect(pending).toMatchObject({ hostname, storeId: s.store.id, tenantId: tenantId() });
    expect(pending).not.toHaveProperty("dnsRecords");
    expect(pending).not.toHaveProperty("lastError");
    const domainId = pending.id;

    if (pending.provider === "development") {
      // Development adapter: add leaves the domain pending with a CNAME and a reason, verify marks it active
      expect(pending.status).toBe("pending");
      expect(pending.verifiedAt).toBeNull();
      expect(pending.statusReason).toEqual(expect.any(String));
      expect(pending.dnsInstructions).toEqual([{ type: "CNAME", host: hostname, value: expect.any(String), purpose: expect.any(String) }]);
      expect(statusReasonText(pending.statusReason, hostname)).toBe("Ambiente de desenvolvimento: clique em “Verificar” para ativar o domínio.");
      expect(dnsSteps(pending)).toHaveLength(1);
    } else {
      expect(["pending", "active", "failed"]).toContain(pending.status);
    }
    if (pending.status === "failed") expect(pending.dnsInstructions).toEqual([]);

    const dup = expectFail(await addDomainAction(null, fd({ storeId: s.store.id, hostname })));
    expect(dup.code).toBe("conflict");
    expect(dup.error).toBe("Esse domínio já está cadastrado.");
    expect(dup.fieldErrors).toEqual({ hostname: dup.error });

    // The API module returns the full domain on verify (the action only reports the status)
    const verifiedDomain = parse<StoreDomain>(domainSchema, await stores.verifyDomain(tenantId(), s.store.id, domainId));
    expect(verifiedDomain.id).toBe(domainId);
    if (pending.provider === "development") {
      expect(verifiedDomain.status).toBe("active");
      expect(verifiedDomain.statusReason).toBeNull();
      expect(verifiedDomain.verifiedAt).not.toBeNull();
      expect(verifiedDomain.dnsInstructions).toHaveLength(1);
    }
    const afterVerify = parse<StoreDomain>(domainSchema, (await stores.listDomains(tenantId(), s.store.id))[0]);
    expect(afterVerify.status).toBe(verifiedDomain.status);

    const verified = await verifyDomainAction(s.store.id, domainId);
    if (verified.ok) {
      expect(["pending", "active", "failed"]).toContain(verified.status);
      if (pending.provider === "development") {
        expect(verified.status).toBe("active");
        expect(verified.message).toBe("Domínio verificado e ativo.");
      }
    } else {
      expect(["gateway_error", "business_rule_violation", "rate_limited"]).toContain(verified.code);
    }

    expectOk(await removeDomainAction(s.store.id, domainId));
    expect(await stores.listDomains(tenantId(), s.store.id)).toEqual([]);
    expect(expectFail(await removeDomainAction(s.store.id, domainId)).code).toBe("not_found");
  });

  // ------------------------------------------------------------ payment credentials

  it("payment credentials: the secret is write-only and the webhook password is returned once", async () => {
    const before = parse<CredentialStatus>(credentialStatusSchema, await stores.getPaymentCredentials(tenantId(), s.store.id));
    expect(before).toMatchObject({ configured: false, mode: null, publicKey: null, webhookUsername: null, updatedAt: null });
    expect((await stores.get(tenantId(), s.store.id)).paymentsMode).toBe("none");

    const secret = `sk_test_${randomBytes(12).toString("hex")}`;
    const saved = expectOk(await savePaymentCredentialsAction(null, fd({ storeId: s.store.id, secretKey: secret, publicKey: `pk_test_${randomBytes(12).toString("hex")}` })));
    const webhook = parse<SaveCredentialsResult>(saveCredentialsSchema, saved.webhook);
    expect(webhook.webhookUsername).toMatch(/^wh_/);
    expect(webhook.storeId).toBe(s.store.id);
    // The mode is derived from the key prefix and shown right after saving (first key: no switch warning)
    expect(webhook.mode).toBe("test");
    expect(saved.modeNotice).toMatchObject({ tone: "info", title: expect.stringContaining("Chave de teste (sandbox) detectada") });
    if (webhook.webhookUrl) expect(webhook.webhookUrl).toContain(`/webhooks/pagarme/${s.store.id}`);
    expect(JSON.stringify(saved)).not.toContain(secret);

    const status = await stores.getPaymentCredentials(tenantId(), s.store.id);
    const parsed = parse<CredentialStatus>(credentialStatusSchema, status);
    expect(parsed).toMatchObject({ configured: true, mode: "test", webhookUsername: webhook.webhookUsername });
    expect((await stores.get(tenantId(), s.store.id)).paymentsMode).toBe("test");
    expect(parseList<Store>(storeSchema, await stores.list(tenantId())).find((store) => store.id === s.store.id)?.paymentsMode).toBe("test");
    expect(parsed.publicKey).toMatch(/^pk_test_/);
    const serialized = JSON.stringify(status);
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain(webhook.webhookPassword);
    for (const forbidden of ["secretKey", "secretCiphertext", "webhookPassword", "webhookPasswordHash"]) expect(status).not.toHaveProperty(forbidden);

    // Saving again rotates the webhook credentials; the mode stays and the notice says so
    const rotated = expectOk(await savePaymentCredentialsAction(null, fd({ storeId: s.store.id, secretKey: `sk_test_${randomBytes(12).toString("hex")}` })));
    expect(rotated.webhook.webhookPassword).not.toBe(webhook.webhookPassword);
    expect(rotated.webhook.webhookUsername).not.toBe(webhook.webhookUsername);
    expect(rotated.modeNotice?.title).toContain("continua em modo de teste");

    const invalid = await apiError(stores.savePaymentCredentials(tenantId(), s.store.id, { secretKey: "short" }));
    expect(invalid).toMatchObject({ status: 400, code: "validation_error" });
    expect(expectFail(await savePaymentCredentialsAction(null, fd({ storeId: s.store.id, secretKey: "short" }))).fieldErrors).toHaveProperty("secretKey");
  });

  // ------------------------------------------------------------ team

  it("team: members, invite (token once), re-invite replaces, list without secrets, revoke, business rules", async () => {
    const me = await account.me();
    const members = parseList<Member>(memberSchema, await team.members(tenantId()));
    const self = members.find((member) => member.userId === me.user.id)!;
    expect(self).toMatchObject({ role: "owner", tenantId: tenantId() });
    expect(members).toHaveLength(1);

    process.env.NEXT_PUBLIC_APP_URL = "https://painel.test";
    const email = `ct-${suffix}@exemplo.com`;
    const invited = expectOk(await inviteMemberAction(null, fd({ email: email.toUpperCase(), role: "operator" })));
    expect(invited.invite).toMatchObject({ email, role: "operator" });
    expect(invited.invite.url).toBe(`https://painel.test/invite?token=${encodeURIComponent(invited.invite.token)}`);
    parse<Invitation & { token: string }>(createdInvitationSchema, { ...invited.invite, id: (await team.invitations(tenantId()))[0]!.id, createdAt: new Date().toISOString() });

    let pending = parseList<Invitation>(invitationSchema, await team.invitations(tenantId()));
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ email, role: "operator" });
    for (const forbidden of ["token", "tokenHash"]) expect(pending[0]).not.toHaveProperty(forbidden);
    expect(new Date(pending[0]!.expiresAt).getTime()).toBeGreaterThan(Date.now() + 6 * 86_400_000);

    // Re-inviting the same e-mail replaces the pending invitation (and its link)
    const again = expectOk(await inviteMemberAction(null, fd({ email, role: "support" })));
    expect(again.invite.token).not.toBe(invited.invite.token);
    pending = parseList<Invitation>(invitationSchema, await team.invitations(tenantId()));
    expect(pending).toHaveLength(1);
    expect(pending[0]!.role).toBe("support");

    const invitationId = pending[0]!.id;
    expectOk(await revokeInvitationAction(invitationId));
    expect(await team.invitations(tenantId())).toEqual([]);
    expect(expectFail(await revokeInvitationAction(invitationId)).code).toBe("not_found");

    // Already a member -> 409 (if the API compares e-mails case-insensitively, the invitation is created and cleaned up)
    const self409 = me.user.email ? await inviteMemberAction(null, fd({ email: me.user.email, role: "admin" })) : null;
    if (self409 && !self409.ok) {
      expect(self409.code).toBe("conflict");
      expect(self409.error).toBe("Essa pessoa já é membro ou já foi convidada.");
      expect(self409.fieldErrors).toEqual({ email: self409.error });
    }
    if (self409?.ok) expectOk(await revokeInvitationAction((await team.invitations(tenantId())).find((item) => item.email === self409.invite.email)!.id));
    expect(await team.invitations(tenantId())).toEqual([]);
    // Owners cannot be invited at the API either
    expect((await apiError(team.invite(tenantId(), { email: `x-${suffix}@exemplo.com`, role: "owner" as never }))).status).toBe(400);

    // The last owner can neither be demoted nor leave: the API says so (business rule)
    const demote = expectFail(await changeMemberRoleAction(self.id, "admin"));
    expect(demote.code).toBe("business_rule_violation");
    expect(demote.detail).toMatch(/at least one owner/);
    const leave = expectFail(await removeMemberAction(self.id, true));
    expect(leave.code).toBe("business_rule_violation");
    expect((await team.members(tenantId())).find((member) => member.id === self.id)?.role).toBe("owner");
  });

  // ------------------------------------------------------------ billing

  it("billing: overview shape; when disabled the UI mapping blocks checkout/portal; fees are tolerant", async () => {
    const overview = parse<BillingOverview>(billingOverviewSchema, await billing.overview(tenantId()));
    expect(overview.plans.some((plan) => plan.key === overview.currentPlan.key)).toBe(true);
    expect(overview.usage.stores).toBe(1);
    expect(overview.usage.members).toBeGreaterThanOrEqual(1);
    for (const resource of PLAN_RESOURCES) {
      expect(overview.usage[resource.usageKey]).toBeGreaterThanOrEqual(0);
      expect(resource.limitKey in overview.currentPlan.limits).toBe(true);
    }
    expect(new Date(overview.monthlyPeriod.end).getTime()).toBeGreaterThan(new Date(overview.monthlyPeriod.start).getTime());
    const storeUsage = usageOf(overview.usage.stores, overview.currentPlan.limits.stores);
    expect(["ok", "warning", "full", "unlimited"]).toContain(storeUsage.level);

    let fees: FeePeriod[] = [];
    try {
      fees = parseList<FeePeriod>(feePeriodSchema, await billing.fees(tenantId(), 10));
    } catch (error) {
      expect(isApiError(error)).toBe(true);
      expect(friendlyError(error as ApiError).message.length).toBeGreaterThan(5);
    }

    if (overview.enabled) {
      // Not creating real Stripe objects: only the pure UI decision is checked
      expect(canStartCheckout(overview)).toBe(overview.subscription === null || !["trialing", "active", "past_due"].includes(overview.subscription.status));
      return;
    }

    expect(fees).toEqual([]);
    expect(overview.subscription).toBeNull();
    expect(overview.upcomingFee).toBeNull();
    expect(canStartCheckout(overview)).toBe(false);
    expect(canOpenPortal(overview)).toBe(false);
    const checkout = expectFail(await startCheckoutAction(overview.plans.find((plan) => plan.purchasable)?.key ?? "pro"));
    expect(checkout.code).toBe("business_rule_violation");
    const portal = expectFail(await openPortalAction());
    expect(portal.code).toBe("business_rule_violation");
  });

  // ------------------------------------------------------------ WhatsApp

  it("agents: create with tools, validate, update, list shape, delete; channels/conversations/order-requests are empty", async () => {
    expect(await agents.list(tenantId())).toEqual([]);

    const created = expectOk(
      await createAgentAction(null, fd({ name: `Sofia ${suffix}`, systemPrompt: "Seja gentil e objetiva.", enabledTools: JSON.stringify(["search_catalog", "quote_cart", "handoff_to_human"]), active: "on" })),
    );
    const agentId = idFrom(created.redirectTo);
    let list = parseList<Agent>(agentSchema, await agents.list(tenantId()));
    // The form does not ask for model or temperature: the platform defaults apply
    expect(list).toEqual([expect.objectContaining({ id: agentId, name: `Sofia ${suffix}`, temperature: 0.3, model: null, active: true, enabledTools: ["search_catalog", "quote_cart", "handoff_to_human"] })]);

    expectOk(await updateAgentAction(null, fd({ agentId, name: `Sofia ${suffix}`, systemPrompt: "", enabledTools: "[]" })));
    list = parseList<Agent>(agentSchema, await agents.list(tenantId()));
    expect(list[0]).toMatchObject({ systemPrompt: "", model: null, temperature: 0.3, enabledTools: [], active: false });

    const unknownTool = await apiError(agents.create(tenantId(), { name: "x", enabledTools: ["rm_rf"] as never }));
    expect(unknownTool).toMatchObject({ status: 400, code: "validation_error" });
    expect(expectFail(await createAgentAction(null, fd({ name: "A", systemPrompt: "x".repeat(8001), enabledTools: "[]" }))).fieldErrors).toHaveProperty("systemPrompt");

    const deleted = expectOk(await deleteAgentAction(agentId));
    expect(deleted.redirectTo).toBe("/agents");
    expect(await agents.list(tenantId())).toEqual([]);
    expect(expectFail(await deleteAgentAction(agentId)).code).toBe("not_found");

    expect(await channels.list(tenantId())).toEqual([]);
    for (const params of [{}, { status: "human" as const }]) {
      const page = await conversations.list(tenantId(), params);
      expect(parseList<Conversation>(conversationSchema, page.items)).toEqual([]);
      expect(page.total).toBe(0);
    }
    const requestsPage = await orderRequests.list(tenantId());
    expect(parseList<OrderRequest>(orderRequestSchema, requestsPage.items)).toEqual([]);
    expect(requestsPage.total).toBe(0);
    for (const status of ["pending", "approved", "rejected"] as const) expect(await orderRequests.list(tenantId(), { status })).toEqual({ items: [], total: 0 });
    expect((await apiError(conversations.messages(tenantId(), randomUUID()))).status).toBe(404);
    expect((await apiError(conversations.list(tenantId(), { status: "weird" as never }))).status).toBe(400);
    expect((await apiError(orderRequests.approve(tenantId(), randomUUID(), [100]))).status).toBe(404);
    expect((await apiError(conversations.setStatus(tenantId(), randomUUID(), "closed"))).status).toBe(404);
  });

  it("channels: creation needs Evolution; success is validated (and cleaned up), failure is mapped", async () => {
    const cloudWithoutCredentials = expectFail(await createChannelAction(null, fd({ storeId: s.store.id, name: "Oficial", integration: "cloud" })));
    expect(Object.keys(cloudWithoutCredentials.fieldErrors ?? {}).sort()).toEqual(["accessToken", "phoneNumberId"]);

    const result = await createChannelAction(null, fd({ storeId: s.store.id, name: `Canal ${suffix}`, integration: "baileys" }));
    if (!result.ok) {
      expect(["business_rule_violation", "gateway_error"]).toContain(result.code);
      expect(result.error).not.toMatch(/erro inesperado/i);
      expect(await channels.list(tenantId())).toEqual([]);
      expect(expectFail(await deleteChannelAction(randomUUID())).code).toBe("not_found");
      return;
    }

    const channel = parse<Channel>(channelSchema, result.channel);
    expect(channel).toMatchObject({ name: `Canal ${suffix}`, integration: "baileys", status: "created", agentId: null, storeId: s.store.id });
    expect(result.channel).not.toHaveProperty("webhookSecretHash");
    if (result.qrSrc) expect(result.qrSrc).toMatch(/^data:image\/(png|jpeg|webp);base64,/);
    const listed = parseList<Channel>(channelSchema, await channels.list(tenantId()));
    expect(listed).toHaveLength(1);
    for (const item of listed) expect(item).not.toHaveProperty("webhookSecretHash");

    const connect = await connectChannelAction(channel.id);
    if (connect.ok) expect(["created", "connecting", "connected", "disconnected"]).toContain(connect.status);
    expectOk(await deleteChannelAction(channel.id));
    expect(await channels.list(tenantId())).toEqual([]);
  });

  // ------------------------------------------------------------ image uploads (signed PUT to the storage)

  describe("image uploads", () => {
    // Real files: the API sniffs the bytes of what it receives (local storage) and the bucket checks type/size (Supabase)
    const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
    const JPEG = Buffer.from("ffd8ffe000104a46494600010100000100010000ffd9", "hex");
    let off = false;
    let learnedMax = 0;
    const isLocal = (url: string) => new URL(url).pathname.startsWith("/v1/dev-uploads/");

    /** Node has no XMLHttpRequest: this adapter lets the dashboard's real `putFile` run against the live storage. */
    class FetchXhr implements XhrLike {
      upload: XhrLike["upload"] = { onprogress: null };
      status = 0;
      timeout = 0;
      withCredentials = false;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onabort: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      private method = "GET";
      private url = "";
      private readonly headers: Record<string, string> = {};
      private readonly controller = new AbortController();
      static sent: Array<{ method: string; url: string; headers: Record<string, string> }> = [];

      open(method: string, url: string) {
        this.method = method;
        this.url = url;
      }
      setRequestHeader(name: string, value: string) {
        this.headers[name] = value;
      }
      send(body: Blob) {
        FetchXhr.sent.push({ method: this.method, url: this.url, headers: { ...this.headers } });
        fetch(this.url, { method: this.method, headers: this.headers, body, signal: this.controller.signal }).then(
          (response) => {
            this.status = response.status;
            this.upload.onprogress?.({ loaded: body.size, total: body.size, lengthComputable: true });
            this.onload?.();
          },
          () => this.onerror?.(),
        );
      }
      abort() {
        this.controller.abort();
        this.onabort?.();
      }
    }

    const ticketFor = async (purpose: "product" | "logo" | "banner", contentType: string, sizeBytes: number, storeId = s.store.id) =>
      requestUploadTicketAction({ storeId, contentType, sizeBytes, purpose });

    async function put(ticket: UploadTicket, bytes: Buffer, type: string) {
      return putFile({ ticket, file: new Blob([new Uint8Array(bytes)], { type }), createXhr: () => new FetchXhr() });
    }

    /** Both steps of an upload exactly as the browser does them: ticket (Server Action), then PUT. Returns the public URL. */
    async function upload(purpose: "product" | "logo", bytes: Buffer, type: string): Promise<{ url: string; ticket: UploadTicket }> {
      const { ticket } = expectOk(await ticketFor(purpose, type, bytes.length));
      expect(await put(ticket, bytes, type)).toEqual({ ok: true });
      return { url: ticket.publicUrl, ticket };
    }

    const productForm = (imageUrls: string[]) =>
      fd({ productId: s.product.id, sku: s.product.sku, name: s.product.name, description: "", retailPriceCents: 10000, wholesalePriceCents: 8000, imageUrls: JSON.stringify(imageUrls), active: "on" });

    it("ticket: the API answers 201 with a signed PUT target; the dashboard validates it and the file is stored and served", async () => {
      const result = await ticketFor("product", "image/png", PNG.length);
      if (!result.ok) {
        // Storage not configured on this API: the mapping is what matters
        expect(result.code).toBe("service_unavailable");
        expect(result.error).toMatch(/não está configurado.*URL da imagem/);
        off = true;
        return;
      }

      const { ticket } = result;
      parse<UploadTicket>(uploadTicketSchema, ticket);
      expect(parseUploadTicket(ticket).ok).toBe(true);
      expect(ticket.method).toBe("PUT");
      expect(ticket.headers["Content-Type"] ?? ticket.headers["content-type"]).toBe("image/png");
      expect(ticket.maxBytes).toBeGreaterThanOrEqual(PNG.length);
      learnedMax = ticket.maxBytes;
      expect(isTicketExpired(ticket)).toBe(false);
      expect(Date.parse(ticket.expiresAt)).toBeGreaterThan(Date.now());
      expect(new URL(ticket.publicUrl).pathname).toMatch(new RegExp(`/${tenantId()}/${s.store.id}/product/[0-9a-f-]{36}\\.png$`));
      // the CSP / origin check the uploader does before PUTting would let this target through
      expect(isUploadOriginAllowed(ticket.uploadUrl, uploadsConfigFromEnv({ NODE_ENV: "production", NEXT_PUBLIC_STORAGE_ORIGIN: new URL(ticket.uploadUrl).origin }))).toBe(true);

      FetchXhr.sent = [];
      const progress = vi.fn();
      const sent = await putFile({ ticket, file: new Blob([new Uint8Array(PNG)], { type: "image/png" }), onProgress: progress, createXhr: () => new FetchXhr() });
      expect(sent).toEqual({ ok: true });
      expect(progress).toHaveBeenCalledWith(PNG.length, PNG.length);
      expect(FetchXhr.sent).toEqual([{ method: "PUT", url: ticket.uploadUrl, headers: ticket.headers }]); // exactly the ticket's headers

      const served = await fetch(ticket.publicUrl);
      expect(served.status).toBe(200);
      expect(served.headers.get("content-type")).toBe("image/png");
      expect(Buffer.from(await served.arrayBuffer()).equals(PNG)).toBe(true);
    });

    it("saves the uploaded images in a product (order kept, reordered) and the logo in the store; clearing works", async (context) => {
      if (off) return context.skip();
      const first = await upload("product", PNG, "image/png");
      const second = await upload("product", JPEG, "image/jpeg");
      expect(second.url).toMatch(/\.jpg$/);
      expect(first.url).not.toBe(second.url);

      expectOk(await updateProductAction(null, productForm([first.url, second.url])));
      expect((await products.get(tenantId(), s.product.id)).imageUrls).toEqual([first.url, second.url]);
      // "Mover para antes": the API keeps the order it is given
      expectOk(await updateProductAction(null, productForm([second.url, first.url])));
      expect(parse<Product>(productSchema, await products.get(tenantId(), s.product.id)).imageUrls).toEqual([second.url, first.url]);
      // an uploaded image can be mixed with a plain https URL, and removed again
      expectOk(await updateProductAction(null, productForm([second.url, "https://cdn.exemplo.com.br/externa.jpg"])));
      expect((await products.get(tenantId(), s.product.id)).imageUrls).toEqual([second.url, "https://cdn.exemplo.com.br/externa.jpg"]);
      expectOk(await updateProductAction(null, productForm([])));
      expect((await products.get(tenantId(), s.product.id)).imageUrls).toEqual([]);
      s.product = parse<Product>(productSchema, await products.get(tenantId(), s.product.id));

      const logo = await upload("logo", PNG, "image/png");
      expect(new URL(logo.url).pathname).toContain(`/${s.store.id}/logo/`);
      const settings = (logoUrl: string) =>
        fd({ storeId: s.store.id, name: s.store.name, slug: s.store.slug, status: "active", description: "", logoUrl, primaryColor: "", contactEmail: "", contactPhone: "", allowedOrigins: "[]", notifyBuyersOnShipment: "on", notifyBuyersOnRefund: "on" });
      expectOk(await updateStoreAction(null, settings(logo.url)));
      expect((await stores.get(tenantId(), s.store.id)).logoUrl).toBe(logo.url);
      expectOk(await updateStoreAction(null, settings("")));
      expect((await stores.get(tenantId(), s.store.id)).logoUrl).toBeNull();
    });

    it("ticket errors are mapped to pt-BR: bad type, too big, empty, unknown store", async (context) => {
      if (off) return context.skip();
      // The action refuses what the API would refuse before any request is made
      for (const type of ["image/svg+xml", "image/gif", "application/pdf"]) expect(expectFail(await ticketFor("product", type, 1000)).error).toBe("Arquivo inválido. Use uma imagem JPEG, PNG, WebP ou AVIF.");
      expect(expectFail(await ticketFor("product", "image/png", 0)).error).toMatch(/Arquivo inválido/);
      expect(expectFail(await ticketFor("avatar" as never, "image/png", 10)).error).toMatch(/Arquivo inválido/);

      // The API's own validation, reached by bypassing the client-side checks
      const svg = await apiError(uploads.createTicket(tenantId(), s.store.id, { contentType: "image/svg+xml" as never, sizeBytes: 100, purpose: "product" }));
      expect(svg).toMatchObject({ status: 400, code: "validation_error" });
      expect(friendlyError(svg).message).toBe("Formato de imagem não aceito. Use JPEG, PNG, WebP ou AVIF.");
      const big = expectFail(await ticketFor("product", "image/png", learnedMax + 1));
      expect(big.code).toBe("validation_error");
      expect(big.error).toBe(`A imagem é grande demais: o máximo é ${formatMegabytes(learnedMax)}.`);
      const empty = await apiError(uploads.createTicket(tenantId(), s.store.id, { contentType: "image/png", sizeBytes: 0, purpose: "product" }));
      expect(friendlyError(empty).message).toBe("O arquivo está vazio.");
      const unknownStore = expectFail(await ticketFor("product", "image/png", 100, randomUUID()));
      expect(unknownStore).toMatchObject({ code: "not_found", error: "Registro não encontrado." });
    });

    it("the storage refuses tampered or mismatching uploads (local adapter) and the failures read well", async (context) => {
      if (off) return context.skip();
      const { ticket } = expectOk(await ticketFor("product", "image/png", PNG.length));
      if (!isLocal(ticket.uploadUrl)) return context.skip(); // a real bucket enforces type/size by its own policy

      const tampered = new URL(ticket.uploadUrl);
      tampered.searchParams.set("sig", "0".repeat(64));
      const bad = await putFile({ ticket: { ...ticket, uploadUrl: tampered.toString() }, file: new Blob([new Uint8Array(PNG)], { type: "image/png" }), createXhr: () => new FetchXhr() });
      expect(bad).toEqual({ ok: false, reason: "http", status: 401 });
      expect(putFailureMessage(bad as Extract<PutResult, { ok: false }>)).toMatch(/autorização de envio expirou ou foi recusada/);

      // the grant is bound to the declared type
      const wrongType = await putFile({ ticket: { ...ticket, headers: { "Content-Type": "image/jpeg" } }, file: new Blob([new Uint8Array(PNG)], { type: "image/jpeg" }), createXhr: () => new FetchXhr() });
      expect(wrongType).toMatchObject({ ok: false, reason: "http", status: 401 });
      // ... and the bytes must be that type
      const notAnImage = await put(ticket, Buffer.from("<script>alert(1)</script>"), "image/png");
      expect(notAnImage).toEqual({ ok: false, reason: "http", status: 400 });
      expect(putFailureMessage(notAnImage as Extract<PutResult, { ok: false }>)).toMatch(/tipo ou conteúdo inválido/);

      // nothing was stored by the failed attempts: saving that URL is refused as "not uploaded yet"
      const refused = expectFail(await updateProductAction(null, productForm([ticket.publicUrl])));
      expect(refused).toMatchObject({ code: "validation_error", error: "Uma das imagens ainda não foi enviada. Envie-a de novo antes de salvar." });
    });

    it("saving an image URL the account never uploaded is refused with a clear message (other tenant, not uploaded yet, odd shapes)", async (context) => {
      if (off) return context.skip();
      const { ticket } = expectOk(await ticketFor("product", "image/png", PNG.length));
      if (!isLocal(ticket.uploadUrl) && !ticket.publicUrl.includes("/storage/v1/")) return context.skip();
      const base = ticket.publicUrl.slice(0, ticket.publicUrl.indexOf(`/${tenantId()}/`));
      const notYet = expectFail(await updateProductAction(null, productForm([ticket.publicUrl])));
      expect(notYet.error).toBe("Uma das imagens ainda não foi enviada. Envie-a de novo antes de salvar.");

      const foreign = `${base}/${randomUUID()}/${s.store.id}/product/${randomUUID()}.png`;
      const other = expectFail(await updateProductAction(null, productForm([foreign])));
      expect(other.error).toBe("Uma das imagens não pertence a esta conta. Envie a imagem novamente.");
      const logoOther = expectFail(
        await updateStoreAction(null, fd({ storeId: s.store.id, name: s.store.name, slug: s.store.slug, status: "active", description: "", logoUrl: foreign, primaryColor: "", contactEmail: "", contactPhone: "", allowedOrigins: "[]", notifyBuyersOnShipment: "on", notifyBuyersOnRefund: "on" })),
      );
      expect(logoOther.error).toBe("Uma das imagens não pertence a esta conta. Envie a imagem novamente.");
      // odd shapes (query strings, traversal) are refused too
      expect(expectFail(await updateProductAction(null, productForm([`${ticket.publicUrl}?x=1`]))).code).toBe("validation_error");
      expect(expectFail(await updateProductAction(null, productForm([`${base}/../etc/passwd.png`]))).code).toBe("validation_error");
      expect((await products.get(tenantId(), s.product.id)).imageUrls).toEqual([]);
    });

    it("429: the per-store ticket limit answers with Retry-After and a readable message", async (context) => {
      const limit = Number(process.env.TEST_UPLOADS_PER_STORE_PER_MINUTE ?? 0);
      if (off || limit < 1) return context.skip(); // set it to the API's UPLOADS_PER_STORE_PER_MINUTE (small) to exercise the limiter
      // A throwaway store: the limit is per store, so the other steps keep their allowance
      const throwaway = await stores.create(tenantId(), { name: `Limite ${suffix}`, slug: `ct-${suffix}-rl` });
      let limited: ActionFailure | null = null;
      for (let attempt = 0; attempt <= limit && !limited; attempt += 1) {
        const result = await ticketFor("product", "image/png", PNG.length, throwaway.id);
        if (!result.ok) limited = result;
      }
      expect(limited, "the upload limit was never reached").not.toBeNull();
      expect(limited).toMatchObject({ code: "rate_limited" });
      expect(limited!.error).toMatch(/^Muitas tentativas em pouco tempo\. Tente novamente em \d+ (segundos?|minutos)\.$/);
      const raw = await apiError(uploads.createTicket(tenantId(), throwaway.id, { contentType: "image/png", sizeBytes: PNG.length, purpose: "product" }));
      expect(raw).toMatchObject({ status: 429, code: "rate_limited" });
      expect(raw.retryAfterSeconds).toBeGreaterThanOrEqual(1);
      // another store of the same tenant is not affected
      expect((await ticketFor("product", "image/png", PNG.length)).ok).toBe(true);
    });
  });

  // ------------------------------------------------------------ store design (theme, preview)

  describe("store design", () => {
    const base = () => ({ ...defaultTheme("#0f766e"), hero: { headline: `Loja ${suffix}`, subheadline: "Importados com garantia", ctaLabel: "Ver produtos" } });

    it("GET theme: no design yet, and only the theme is returned", async () => {
      const raw = await theme.get(tenantId(), s.store.id);
      const response = parse<ThemeResponse>(themeResponseSchema, raw);
      expect(response.theme).toBeNull();
      expect(Object.keys(raw)).toEqual(["theme"]);
    });

    it("POST preview: signed token for ~30 minutes, slug of the store, theme echoed; the preview URL builder uses it", async () => {
      const preview = parse<ThemePreview>(themePreviewSchema, await theme.preview(tenantId(), s.store.id, base()));
      expect(preview.slug).toBe(s.storeSlug);
      expect(preview.theme.hero.headline).toBe(`Loja ${suffix}`);
      const now = Date.now();
      expect(isPreviewExpired(preview.expiresAt, now)).toBe(false);
      expect(isPreviewExpired(preview.expiresAt, Date.parse(preview.expiresAt) + 1)).toBe(true);
      expect(minutesLeft(preview.expiresAt, now)).toBeGreaterThanOrEqual(29);
      expect(minutesLeft(preview.expiresAt, now)).toBeLessThanOrEqual(30);

      const url = withPreviewToken(storefrontBaseUrl({ storeSlug: preview.slug }, { storefrontUrl: "https://loja.exemplo.com" })!, preview.token);
      expect(new URL(url).searchParams.get("preview")).toBe(preview.token);

      const viaAction = expectOk(await previewThemeAction(s.store.id, base()));
      expect(viaAction.token).toMatch(/\S{20,}/);
      expect(viaAction.theme.hero.headline).toBe(`Loja ${suffix}`);
    });

    it("the contrast mirror matches the API's auto-correction of unreadable text colors", async () => {
      const palettes: StoreTheme["palette"][] = [
        { primary: "#0f766e", accent: null, background: "#ffffff", surface: "#f6f7f9", text: "#eeeeee", muted: "#dddddd" },
        { primary: "#0f766e", accent: "#f59e0b", background: "#101828", surface: "#1d2939", text: "#222222", muted: "#444444" },
        { primary: "#0f766e", accent: null, background: "#ffffff", surface: "#ffffff", text: "#1a2230", muted: "#5b6675" },
        { primary: "#0f766e", accent: null, background: "#ffffff", surface: "#ffffff", text: "#1a2230", muted: null },
      ];
      for (const palette of palettes) {
        const preview = parse<ThemePreview>(themePreviewSchema, await theme.preview(tenantId(), s.store.id, { ...base(), palette }));
        const mine = effectivePalette(palette);
        expect(preview.theme.palette.text.toLowerCase()).toBe(mine.text);
        expect(preview.theme.palette.muted?.toLowerCase()).toBe(mine.muted?.toLowerCase());
        expect(preview.theme.palette.background).toBe(palette.background);
      }
    });

    it("PUT saves the design (validated, normalized), GET returns it, null goes back to the default look", async () => {
      const draft = base();
      const saved = expectOk(await saveThemeAction(s.store.id, { ...draft, sections: ["benefits", "featured", "contact"], benefits: [{ title: "Garantia", text: "12 meses em todos os produtos" }], about: "Importamos do Paraguai." }));
      expect(parse<StoreTheme>(storeThemeSchema, saved.theme)).toMatchObject({ sections: ["benefits", "featured", "contact"], about: "Importamos do Paraguai." });

      const got = parse<ThemeResponse>(themeResponseSchema, await theme.get(tenantId(), s.store.id));
      expect(got.theme).toEqual(saved.theme);
      expect(got.theme?.benefits).toEqual([{ title: "Garantia", text: "12 meses em todos os produtos" }]);
      // a stored design is still reachable by the store settings (GET /stores/:id keeps working)
      expect((await stores.get(tenantId(), s.store.id)).id).toBe(s.store.id);

      const cleared = expectOk(await saveThemeAction(s.store.id, null));
      expect(cleared.theme).toBeNull();
      expect((await theme.get(tenantId(), s.store.id)).theme).toBeNull();
    });

    it("validation: the dashboard and the API both reject bad themes with field errors mapped to the editor keys", async () => {
      const tooLong = { ...base(), hero: { ...base().hero, headline: "x".repeat(81) } };
      const local = expectFail(await saveThemeAction(s.store.id, tooLong));
      expect(local.fieldErrors).toHaveProperty(["hero.headline"]);

      const raw = await apiError(theme.save(tenantId(), s.store.id, tooLong as StoreTheme));
      expect(raw).toMatchObject({ status: 400, code: "validation_error" });
      expect(raw.message).toMatch(/^theme\.hero\.headline:/);
      expect(apiFieldErrors(raw.message)).toHaveProperty(["hero.headline"]);
      expect(friendlyError(raw).message).toBe("O design tem campos inválidos. Revise os campos destacados.");

      const unknownKey = await apiError(theme.save(tenantId(), s.store.id, { ...base(), css: "body{}" } as unknown as StoreTheme));
      expect(unknownKey.status).toBe(400);
      const badFont = await apiError(theme.preview(tenantId(), s.store.id, { ...base(), fontPair: "comic-sans" } as unknown as StoreTheme));
      expect(apiFieldErrors(badFont.message)).toHaveProperty(["fontPair"]);
      const markup = await apiError(theme.save(tenantId(), s.store.id, { ...base(), about: "<script>alert(1)</script>" }));
      expect(apiFieldErrors(markup.message)).toHaveProperty(["about"]);
      expect(expectFail(await saveThemeAction("not-a-uuid", null)).error).toBe("Loja inválida.");
    });

    it("an unknown store is a 404 for every design call", async () => {
      const id = randomUUID();
      expect((await apiError(theme.get(tenantId(), id))).status).toBe(404);
      expect((await apiError(theme.save(tenantId(), id, null))).status).toBe(404);
      expect((await apiError(theme.preview(tenantId(), id, base()))).status).toBe(404);
      expect(expectFail(await saveThemeAction(id, null)).code).toBe("not_found");
    });
  });

  // ------------------------------------------------------------ dashboard summary

  it("dashboard summary reflects the scenario (completed + cancelled orders, revenue today)", async () => {
    const summary = parse<DashboardSummary>(dashboardSummarySchema, await dashboard.summary(tenantId()));
    expect(summary.orders.byStatus).toMatchObject({ completed: 1, cancelled: 1, pending_payment: 0, paid: 0, in_fulfillment: 0 });
    expect(summary.orders.awaitingShipment).toBe(0);
    expect(summary.orders.testOrders).toBe(0); // every order so far was created by staff, which is never a test order
    expect(summary.revenue.todayCents).toBeGreaterThanOrEqual(s.order.totalCents);
    expect(summary.revenue.monthCents).toBeGreaterThanOrEqual(summary.revenue.todayCents);
    expect(summary.pendingOrderRequests).toBe(0);
    expect(summary.conversationsWithStaff).toBe(0);
  });

  // ------------------------------------------------------------ analytics: funnel by agent

  it("the agent funnel answers for the requested period, empty while nobody has chatted, and rejects a period that is too long", async () => {
    const funnel = parse<AgentFunnel>(agentFunnelSchema, await analytics.agentFunnel(tenantId(), { from: "2026-01-01", to: "2026-01-31" }));
    expect([funnel.from, funnel.to]).toEqual(["2026-01-01", "2026-01-31"]);
    expect(funnel.agents).toEqual([]);
    expect(funnel.total.conversations).toBe(0);
    parse<AgentFunnel>(agentFunnelSchema, await analytics.agentFunnel(tenantId()));
    expect((await apiError(analytics.agentFunnel(tenantId(), { from: "2020-01-01", to: "2026-01-31" }))).status).toBe(400);
  });

  // ------------------------------------------------------------ carriers, shipment timeline, refunds

  const extra = {} as { order3: OrderDetail; shipments3: Shipment[]; fake?: FakePagarme };

  const newOrder = async (unitPriceCents: number, quantity: number, markPaid: boolean) => {
    const created = expectOk(
      await createOrderAction(null, fd({ storeId: s.store.id, customerId: s.wholesaleCustomer.id, items: JSON.stringify([{ description: "Item de teste", unitPriceCents, quantity }]) })),
    );
    const id = idFrom(created.redirectTo);
    if (markPaid) expectOk(await markOrderPaidAction(id));
    return parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), id));
  };

  const refundInput = (orderId: string, over: Partial<Parameters<typeof createRefundAction>[0]> = {}) => ({
    orderId,
    idempotencyKey: newIdempotencyKey(),
    amountCents: 1000,
    reason: "customer_request" as const,
    manual: false,
    ...over,
  });

  it("GET /carriers: catalog shape; every example passes the dashboard's own tracking-code check", async () => {
    const list = parseList<Carrier>(carrierSchema, await carriers.list(tenantId()));
    expect(list.map((carrier) => carrier.code)).toEqual(expect.arrayContaining(["correios", "jadlog"]));
    expect(list.find((carrier) => carrier.code === "correios")).toMatchObject({ displayName: "Correios", codeExample: "AB123456789BR" });
    for (const carrier of list) {
      if (carrier.trackingUrlTemplate) expect(carrier.trackingUrlTemplate, carrier.code).toContain("{code}");
      if (carrier.codePattern) expect(() => new RegExp(carrier.codePattern!), carrier.code).not.toThrow();
      if (carrier.codePattern && carrier.codeExample) expect(checkTrackingCode(carrier.codeExample, carrier), carrier.code).toMatchObject({ state: "ok" });
    }
  });

  it("shipment with a catalog carrier: a wrong tracking format is a field error, 'force' saves it, the tracking link comes back", async () => {
    extra.order3 = await newOrder(5000, 2, true);
    const line = extra.order3.items[0]!;
    const base = { orderId: extra.order3.id, items: JSON.stringify([{ orderItemId: line.id, quantity: 1 }]), carrierCode: "correios", carrier: "" };

    const mismatch = expectFail(await addShipmentAction(null, fd({ ...base, trackingCode: "123" })));
    expect(mismatch.fieldErrors?.trackingCode, JSON.stringify(mismatch)).toBeTruthy();
    expect((await orders.get(tenantId(), extra.order3.id)).shipments).toHaveLength(0);

    // Typing a catalog carrier's name (or alias) in the free-text field is validated like picking it
    const alias = expectFail(await addShipmentAction(null, fd({ ...base, carrierCode: "", carrier: "Jadlog", trackingCode: "JD0001234" })));
    expect(alias.fieldErrors?.trackingCode, JSON.stringify(alias)).toMatch(/não parece ser de Jadlog/);
    expect((await orders.get(tenantId(), extra.order3.id)).shipments).toHaveLength(0);

    expectOk(await addShipmentAction(null, fd({ ...base, trackingCode: " ab 123 456 789 br " })));
    expectOk(await addShipmentAction(null, fd({ ...base, trackingCode: "123", force: "on" })));
    const current = parse<Order>(orderSchema, await orders.get(tenantId(), extra.order3.id));
    expect(current.shipments).toHaveLength(2);
    const [valid, forced] = current.shipments as [Shipment, Shipment];
    expect(valid).toMatchObject({ carrierCode: "correios", trackingCode: "AB123456789BR" });
    expect(valid.trackingUrl).toBe("https://rastreamento.correios.com.br/app/index.php?objetos=AB123456789BR");
    expect(forced).toMatchObject({ carrierCode: "correios", trackingCode: "123" });
    extra.shipments3 = current.shipments;

    // A free-text carrier is never validated
    const free = expectFail(await addShipmentAction(null, fd({ orderId: extra.order3.id, items: JSON.stringify([{ orderItemId: line.id, quantity: 1 }]), carrier: "Transportadora Silva", trackingCode: "ABC123" })));
    expect(free.fieldErrors?.trackingCode).toBeUndefined(); // the order is fully allocated already: not a tracking error
  });

  it("shipment timeline: manual events (source, visibility, Brasília time), newest first; invalid events map", async () => {
    const shipment = extra.shipments3[0]!;
    expectOk(await addShipmentEventAction(null, fd({ orderId: extra.order3.id, shipmentId: shipment.id, description: "Objeto postado na agência", location: "Foz do Iguaçu/PR", occurredAt: "2026-01-02T10:30", visibleToBuyer: "on" })));
    expectOk(await addShipmentEventAction(null, fd({ orderId: extra.order3.id, shipmentId: shipment.id, description: "Em trânsito para São Paulo", occurredAt: "2026-01-03T08:00" })));

    const events = parseList<ShipmentEvent>(shipmentEventSchema, await orders.listShipmentEvents(tenantId(), extra.order3.id, shipment.id));
    const posted = events.find((event) => event.description === "Objeto postado na agência")!;
    expect(posted).toMatchObject({ shipmentId: shipment.id, location: "Foz do Iguaçu/PR", occurredAt: "2026-01-02T13:30:00.000Z", visibleToBuyer: true });
    expect(eventSource(posted.source)).toEqual({ label: "Manual", automatic: false });
    const transit = events.find((event) => event.description === "Em trânsito para São Paulo")!;
    expect(transit).toMatchObject({ location: null, visibleToBuyer: false });
    const sorted = sortEvents(events).map((event) => event.id);
    expect(sorted.indexOf(transit.id)).toBeLessThan(sorted.indexOf(posted.id));
    // Creating a shipment already writes its first entry ("Remessa criada", source `manual`), so a quiet shipment has exactly one
    const created = parseList<ShipmentEvent>(shipmentEventSchema, await orders.listShipmentEvents(tenantId(), extra.order3.id, extra.shipments3[1]!.id));
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ description: "Remessa criada", status: "pending", visibleToBuyer: true });

    const future = await apiError(orders.addShipmentEvent(tenantId(), extra.order3.id, shipment.id, { description: "Do futuro", occurredAt: new Date(Date.now() + 86_400_000).toISOString() }));
    expect(future).toMatchObject({ status: 422, code: "business_rule_violation" }); // well-formed but in the future (malformed stays 400)
    expect(friendlyError(future).message, future.message).toBe("A data e hora do evento não pode estar no futuro.");
    expect(apiFieldErrors(future.message)).toEqual({ occurredAt: "A data e hora do evento não pode estar no futuro." });
    expect((await apiError(orders.addShipmentEvent(tenantId(), extra.order3.id, shipment.id, { description: "Data torta", occurredAt: "ontem" }))).status).toBe(400);
    expect((await apiError(orders.addShipmentEvent(tenantId(), extra.order3.id, shipment.id, { description: "x".repeat(501) }))).status).toBe(400);
    expect((await apiError(orders.addShipmentEvent(tenantId(), extra.order3.id, randomUUID(), { description: "Sem envio" }))).status).toBe(404);
    expect((await apiError(orders.listShipmentEvents(tenantId(), randomUUID(), shipment.id))).status).toBe(404);
    expect(expectFail(await addShipmentEventAction(null, fd({ orderId: extra.order3.id, shipmentId: shipment.id, description: "" }))).fieldErrors).toHaveProperty("description");
  });

  it("notifyBuyersOnRefund: defaults to true, is independent of the shipment switch, PATCH round trip", async () => {
    expect((await stores.get(tenantId(), s.store.id)).notifyBuyersOnRefund).toBe(true);
    expect(await stores.update(tenantId(), s.store.id, { notifyBuyersOnRefund: false })).toMatchObject({ notifyBuyersOnRefund: false, notifyBuyersOnShipment: true });
    expect(parseList<Store>(storeSchema, await stores.list(tenantId())).find((store) => store.id === s.store.id)?.notifyBuyersOnRefund).toBe(false);
    expect(await stores.update(tenantId(), s.store.id, { notifyBuyersOnRefund: true })).toMatchObject({ notifyBuyersOnRefund: true });
    expect((await apiError(stores.update(tenantId(), s.store.id, { notifyBuyersOnRefund: "yes" as unknown as boolean }))).status).toBe(400);
  });

  it("refunds on an order paid by hand: gateway refund is refund_not_supported (offers the manual path); manual refunds replay by key", async () => {
    const orderId = extra.order3.id; // paid, 10 000 centavos
    expect(canOfferRefund(extra.order3, true)).toBe(true);
    expect(canOfferRefund(extra.order3, false)).toBe(false);

    const unsupported = expectFail(await createRefundAction(refundInput(orderId, { amountCents: 3000 })));
    expect(unsupported.code).toBe("refund_not_supported");
    expect(offersManualRefund(unsupported.code)).toBe(true);
    expect(unsupported.error).toMatch(/reembolso manual/);
    expect(unsupported.error).toBe(friendlyError(new ApiError(422, "refund_not_supported", "this order was not paid through the payment gateway: record the refund as manual (\"manual\": true)")).message);
    expect(parseList<Refund>(refundSchema, await orders.listRefunds(tenantId(), orderId))).toEqual([]);

    const key = newIdempotencyKey();
    const manual = { amountCents: 3000, reason: "customer_request" as const, note: "Cliente desistiu", manual: true };
    const first = expectOk(await createRefundAction(refundInput(orderId, { ...manual, idempotencyKey: key })));
    expect(first.replayed).toBe(false);
    const refund = parse<Refund>(refundSchema, first.refund);
    expect(refund).toMatchObject({ orderId, amountCents: 3000, reason: "customer_request", note: "Cliente desistiu", status: "succeeded", source: "manual", chargeRef: null });

    const replay = expectOk(await createRefundAction(refundInput(orderId, { ...manual, idempotencyKey: key })));
    expect(replay).toMatchObject({ replayed: true });
    expect(replay.refund.id).toBe(refund.id);
    expect(replay.message).toMatch(/nada foi reembolsado de novo/);
    expect(parseList<Refund>(refundSchema, await orders.listRefunds(tenantId(), orderId))).toHaveLength(1);

    const conflict = expectFail(await createRefundAction(refundInput(orderId, { ...manual, idempotencyKey: key, amountCents: 1000 })));
    expect(conflict).toMatchObject({ code: "conflict", error: "Esta tentativa de reembolso já foi usada com outros dados. Feche o diálogo e abra de novo para gerar uma nova." });
    expect(outcomeOf(conflict)).toBe("key_conflict");
    expect(afterAttempt(keyFor(null, "fp", () => key), outcomeOf(conflict))).toBeNull();

    const detail = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), orderId));
    expect(detail.refundedCents).toBe(3000);
    expect(refundSummary(detail, [refund])).toMatchObject({ refundedCents: 3000, remainingCents: 7000, netCents: 7000 });
    // The orders LIST carries refundedCents too (badge and net), without opening the order
    const inList = (await orders.list(tenantId(), { limit: 100 })).items.find((order) => order.id === orderId)!;
    expect(inList.refundedCents).toBe(3000);
    expect((await orders.list(tenantId(), { limit: 100 })).items.filter((order) => order.id !== orderId).every((order) => typeof order.refundedCents === "number")).toBe(true);

    const over = expectFail(await createRefundAction(refundInput(orderId, { amountCents: 7001, manual: true })));
    expect(over.code).toBe("business_rule_violation");
    expect(over.error, over.error).toMatch(/R\$\s*70,00/);

    // Raw contract: the key is mandatory and validated, the reason is an enum
    expect((await apiError(orders.createRefund(tenantId(), orderId, { amountCents: 100, reason: "fraud", manual: true }, "short"))).status).toBe(400);
    expect((await apiError(orders.createRefund(tenantId(), orderId, { amountCents: 100, reason: "because" as never, manual: true }, newIdempotencyKey()))).status).toBe(400);
    expect((await apiError(orders.createRefund(tenantId(), randomUUID(), { amountCents: 100, reason: "fraud", manual: true }, newIdempotencyKey()))).status).toBe(404);

    // Refund the rest: nothing is left afterwards
    const rest = expectOk(await createRefundAction(refundInput(orderId, { amountCents: 7000, reason: "other", manual: true })));
    expect(rest.refund.amountCents).toBe(7000);
    const after = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), orderId));
    expect(after.refundedCents).toBe(10000);
    const history = parseList<Refund>(refundSchema, await orders.listRefunds(tenantId(), orderId));
    expect(history).toHaveLength(2);
    expect(refundSummary(after, history)).toMatchObject({ remainingCents: 0, netCents: 0 });
    expect(canOfferRefund(after, true, history)).toBe(false);
    const nothingLeft = expectFail(await createRefundAction(refundInput(orderId, { amountCents: 100, manual: true })));
    expect(nothingLeft.code).toBe("business_rule_violation");

    // An unpaid order cannot be refunded
    const unpaid = await newOrder(1000, 1, false);
    const notPaid = expectFail(await createRefundAction(refundInput(unpaid.id, { manual: true })));
    expect(notPaid.code).toBe("business_rule_violation");
    expect(notPaid.error).toMatch(/pagos?/i);
    expectOk(await cancelOrderAction(unpaid.id));
  });

  describe.skipIf(!process.env.TEST_FAKE_PAGARME_PORT)("gateway refunds (fake Pagar.me)", () => {
    let fake: FakePagarme;
    let webhook: SaveCredentialsResult;

    beforeAll(async () => {
      fake = await startFakePagarme(Number(process.env.TEST_FAKE_PAGARME_PORT));
      // A production-shaped key on purpose: a `sk_test_` key would put the store in test mode (see "store test mode" below)
      const saved = expectOk(await savePaymentCredentialsAction(null, fd({ storeId: s.store.id, secretKey: `sk_live_${randomBytes(12).toString("hex")}` })));
      webhook = saved.webhook;
    });
    afterAll(async () => {
      await fake?.close();
    });

    const sendWebhook = (type: string, data: unknown) =>
      fetch(`${process.env.API_URL}/webhooks/pagarme/${s.store.id}`, {
        method: "POST",
        headers: { authorization: `Basic ${Buffer.from(`${webhook.webhookUsername}:${webhook.webhookPassword}`).toString("base64")}`, "content-type": "application/json" },
        body: JSON.stringify({ id: randomUUID(), type, data }),
      });

    /** An order the buyer paid at the gateway: the webhook (confirmed by reading the order back from the fake) marks it paid. */
    const paidAtGateway = async (totalCents: number, method: string) => {
      const order = await newOrder(totalCents, 1, false);
      const providerOrderId = `or_${randomBytes(6).toString("hex")}`;
      fake.register(providerOrderId, { code: order.id, amountCents: totalCents, method });
      const response = await sendWebhook("order.paid", { id: providerOrderId });
      expect(response.status, await response.clone().text()).toBeLessThan(300);
      const paid = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), order.id));
      expect(paid.status).toBe("paid");
      return { order: paid, providerOrderId };
    };

    it("pix: partial then full refund through the gateway; replay does not call it again; rejection is stored and replayed", async () => {
      const { order, providerOrderId } = await paidAtGateway(10000, "pix");
      const [payment] = parseList<Payment>(paymentSchema, await orders.listPayments(tenantId(), order.id));
      expect(payment).toMatchObject({ status: "paid" });

      const key = newIdempotencyKey();
      const first = expectOk(await createRefundAction(refundInput(order.id, { amountCents: 3000, idempotencyKey: key })));
      expect(parse<Refund>(refundSchema, first.refund)).toMatchObject({ status: "succeeded", source: "gateway", amountCents: 3000 });
      expect(first.refund.chargeRef).toBe(`ch_${providerOrderId}`);
      expect(fake.canceledCents(providerOrderId)).toBe(3000);
      expect(first.message).toMatch(/concluído/);
      expect((await orders.listPayments(tenantId(), order.id))[0]!.status).toBe("partially_refunded");
      expect((await orders.get(tenantId(), order.id)).refundedCents).toBe(3000);

      const replay = expectOk(await createRefundAction(refundInput(order.id, { amountCents: 3000, idempotencyKey: key })));
      expect(replay.replayed).toBe(true);
      expect(fake.refundCalls()).toHaveLength(1);

      expectFail(await createRefundAction(refundInput(order.id, { amountCents: 7001 })));

      // The gateway says no: stored as failed, nothing is refunded, a retry with the same key answers the same way
      fake.setRefundMode("reject");
      const rejectedKey = newIdempotencyKey();
      const rejected = expectFail(await createRefundAction(refundInput(order.id, { amountCents: 2000, idempotencyKey: rejectedKey })));
      expect(["gateway_error", "business_rule_violation", "gateway_rejected"]).toContain(rejected.code);
      expect(outcomeOf(rejected)).toBe("other_failure"); // the dialog keeps its key so a retry replays
      const again = expectFail(await createRefundAction(refundInput(order.id, { amountCents: 2000, idempotencyKey: rejectedKey })));
      expect(again.code).toBe(rejected.code);
      fake.setRefundMode("ok");
      const history = parseList<Refund>(refundSchema, await orders.listRefunds(tenantId(), order.id));
      expect(history.find((refund) => refund.status === "failed")).toMatchObject({ source: "gateway", amountCents: 2000 });
      expect((await orders.get(tenantId(), order.id)).refundedCents).toBe(3000);

      const rest = expectOk(await createRefundAction(refundInput(order.id, { amountCents: 7000, reason: "fraud" })));
      expect(rest.refund.status).toBe("succeeded");
      expect(fake.refundCalls().map((call) => [call.amountCents, call.reason])).toEqual([[3000, null], [2000, null], [7000, "4352"]]);
      expect((await orders.listPayments(tenantId(), order.id))[0]!.status).toBe("refunded");
      const final = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), order.id));
      expect(final.refundedCents).toBe(10000);
      expect(refundSummary(final, parseList<Refund>(refundSchema, await orders.listRefunds(tenantId(), order.id)))).toMatchObject({ remainingCents: 0, netCents: 0 });
    });

    it("a refund the gateway accepts but has not finished stays pending until its webhook settles it", async () => {
      const { order, providerOrderId } = await paidAtGateway(4000, "pix");
      fake.setRefundMode("pending");
      try {
        const result = expectOk(await createRefundAction(refundInput(order.id, { amountCents: 4000 })));
        expect(result.refund.status).toBe("pending");
        expect(result.message).toMatch(/Aguardando/);
      } finally {
        fake.setRefundMode("ok");
      }
      const detail = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), order.id));
      expect(detail.refundedCents).toBe(0);
      const pending = parseList<Refund>(refundSchema, await orders.listRefunds(tenantId(), order.id));
      expect(refundSummary(detail, pending)).toMatchObject({ pendingCents: 4000, remainingCents: 0 });
      expect(canOfferRefund(detail, true, pending)).toBe(false);

      fake.settle(providerOrderId, 4000);
      const settled = await sendWebhook("charge.refunded", { order: { id: providerOrderId } });
      expect(settled.status).toBeLessThan(300);
      expect(parseList<Refund>(refundSchema, await orders.listRefunds(tenantId(), order.id))[0]).toMatchObject({ status: "succeeded", source: "gateway" });
      expect((await orders.get(tenantId(), order.id)).refundedCents).toBe(4000);
    });

    it("boleto: the gateway cannot refund it (refund_not_supported, stored); the manual record then succeeds", async () => {
      const { order } = await paidAtGateway(4000, "boleto");
      const refused = expectFail(await createRefundAction(refundInput(order.id, { amountCents: 4000 })));
      expect(refused.code).toBe("refund_not_supported");
      expect(offersManualRefund(refused.code)).toBe(true);
      expect(fake.refundCalls().every((call) => call.amountCents !== 4000 || call.chargeId.startsWith("ch_or_"))).toBe(true);

      const manual = expectOk(await createRefundAction(refundInput(order.id, { amountCents: 4000, manual: true })));
      expect(manual.refund).toMatchObject({ status: "succeeded", source: "manual" });
      expect((await orders.listPayments(tenantId(), order.id))[0]!.status).toBe("refunded");
      const history = parseList<Refund>(refundSchema, await orders.listRefunds(tenantId(), order.id));
      expect(history.map((refund) => [refund.source, refund.status]).sort()).toEqual([["gateway", "failed"], ["manual", "succeeded"]]);
    });
  });

  // ------------------------------------------------------------ store test mode

  /** What "store test mode" leaves behind for the back-office reads further down. */
  const testMode = { testOrders: 0 };

  describe.skipIf(!process.env.TEST_FAKE_PAGARME_PORT)("store test mode (fake Pagar.me)", () => {
    let fake: FakePagarme;
    let webhook: SaveCredentialsResult;
    const made = {} as { liveOrderId: string; testOrderId: string; testOrderTotal: number };

    beforeAll(async () => {
      fake = await startFakePagarme(Number(process.env.TEST_FAKE_PAGARME_PORT));
    });
    afterAll(async () => {
      await fake?.close();
    });

    /** The key shape decides the mode: `sk_test_` = sandbox, anything else (here `sk_live_`) = production. */
    const saveKey = async (prefix: "sk_test_" | "sk_live_") => {
      const secret = `${prefix}${randomBytes(12).toString("hex")}`;
      const result = expectOk(await savePaymentCredentialsAction(null, fd({ storeId: s.store.id, secretKey: secret })));
      expect(JSON.stringify(result)).not.toContain(secret);
      webhook = result.webhook;
      return result;
    };
    const currentMode = async () => parse<CredentialStatus>(credentialStatusSchema, await stores.getPaymentCredentials(tenantId(), s.store.id)).mode;
    const storeMode = async () => parse<Store>(storeSchema, await stores.get(tenantId(), s.store.id)).paymentsMode;
    const summary = async () => parse<DashboardSummary>(dashboardSummarySchema, await dashboard.summary(tenantId()));

    /** A buyer's checkout through the public API (the way a storefront does it). */
    const buy = async () => {
      const response = await fetch(`${process.env.API_URL}/v1/public/stores/${s.store.slug}/checkout`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": randomUUID() },
        body: JSON.stringify({ items: [{ productId: s.product.id, quantity: 1 }], customer: { name: "Comprador Teste", email: `buyer-${suffix}@exemplo.com` } }),
      });
      const body = (await response.json()) as { reference: string; token: string; status: string; isTest: boolean; totalCents: number; checkoutUrl: string | null; paymentIssue: string | null };
      expect(response.status, JSON.stringify(body)).toBe(201);
      return body;
    };
    const orderOf = async (reference: string) => {
      const page = await orders.list(tenantId(), { q: reference, limit: 100 });
      expect(page.items).toHaveLength(1);
      return parse<OrderSummary>(orderSummarySchema, page.items[0]);
    };
    const sendWebhook = (type: string, data: unknown) =>
      fetch(`${process.env.API_URL}/webhooks/pagarme/${s.store.id}`, {
        method: "POST",
        headers: { authorization: `Basic ${Buffer.from(`${webhook.webhookUsername}:${webhook.webhookPassword}`).toString("base64")}`, "content-type": "application/json" },
        body: JSON.stringify({ id: randomUUID(), type, data }),
      });

    it("a production key: the save answer says live, leaving test mode is warned about, and a public checkout is a live order", async () => {
      const prior = await currentMode();
      const result = await saveKey("sk_live_");
      expect(parse<SaveCredentialsResult>(saveCredentialsSchema, result.webhook).mode).toBe("live");
      expect(result.modeNotice).toEqual(describeModeChange(prior, "live"));
      if (prior === "test") expect(result.modeNotice).toMatchObject({ tone: "warning", text: expect.stringContaining("A partir de agora os pedidos serão reais") });
      expect(await currentMode()).toBe("live");
      expect(await storeMode()).toBe("live");

      const placed = await buy();
      expect(placed).toMatchObject({ isTest: false, status: "pending_payment", paymentIssue: null });
      expect(placed.checkoutUrl).toMatch(/^https:\/\/checkout\.fake\.test\//);
      expect(fake.paymentLinkCalls().at(-1)).toMatchObject({ sandboxKey: false });
      const row = await orderOf(placed.reference);
      expect(row.isTest).toBe(false);
      made.liveOrderId = row.id;
    });

    it("a sandbox key: production -> test is warned about, the store and credentials say test, and the audit trail has the mode before -> after", async () => {
      const result = await saveKey("sk_test_");
      expect(parse<SaveCredentialsResult>(saveCredentialsSchema, result.webhook).mode).toBe("test");
      expect(result.modeNotice).toMatchObject({ tone: "warning", text: expect.stringContaining("pedidos novos serão de teste e não entram no faturamento") });
      expect(await currentMode()).toBe("test");
      expect(await storeMode()).toBe("test");
      expect(parseList<Store>(storeSchema, await stores.list(tenantId())).find((store) => store.id === s.store.id)?.paymentsMode).toBe("test");

      const entry = parse<AuditLog>(auditLogSchema, (await audit.list(tenantId(), { action: "gateway_credentials.saved", limit: 1 })).items[0]);
      const modeRow = changeSummary(entry.changes, entry.entityType).rows.find((row) => row.key === "mode");
      expect(modeRow).toMatchObject({ label: "Modo da chave", before: "Produção", after: "Teste (sandbox)" });
    });

    it("public checkout in test mode makes test orders: isTest, the list filter (all / exclude / only) with its total, 400 for another value, summary left alone", async () => {
      const base = await summary();
      expect(base.orders.testOrders).toBe(0);

      const first = await buy();
      expect(first).toMatchObject({ isTest: true, status: "pending_payment", paymentIssue: null });
      expect(first.checkoutUrl).toMatch(/^https:\/\/checkout\.fake\.test\//); // payment links keep working (against the sandbox)
      expect(fake.paymentLinkCalls().at(-1)).toMatchObject({ sandboxKey: true });
      const second = await buy();
      expect(second.isTest).toBe(true);
      testMode.testOrders = 2;

      const row = await orderOf(first.reference);
      expect(row.isTest).toBe(true);
      made.testOrderId = row.id;
      made.testOrderTotal = row.totalCents;
      expect(parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), row.id)).isTest).toBe(true);

      const onlyTest = await orders.list(tenantId(), { test: "only", limit: 100 });
      expect(parseList<OrderSummary>(orderSummarySchema, onlyTest.items).every((order) => order.isTest)).toBe(true);
      expect(onlyTest.total).toBe(2);
      const liveOnly = await orders.list(tenantId(), { test: "exclude", limit: 100 });
      expect(parseList<OrderSummary>(orderSummarySchema, liveOnly.items).every((order) => !order.isTest)).toBe(true);
      expect(liveOnly.items.map((order) => order.id)).toContain(made.liveOrderId);
      const everything = await orders.list(tenantId(), { limit: 100 });
      expect(everything.total).toBe(onlyTest.total! + liveOnly.total!); // `all` is the default
      expect(await orders.list(tenantId(), { test: "only", limit: 1, offset: 1 })).toMatchObject({ total: 2, items: [expect.anything()] });
      expect(await orders.list(tenantId(), { test: "only", q: second.reference })).toMatchObject({ total: 1 });
      expect(await orders.list(tenantId(), { test: "exclude", q: second.reference })).toEqual({ items: [], total: 0 });
      expect(await apiError(apiFetch<unknown>("/orders", { tenantId: tenantId(), query: { test: "bogus" } }))).toMatchObject({ status: 400, code: "validation_error" });

      // Revenue and the live counts do not move; the test orders are counted apart
      const after = await summary();
      expect(after.orders.testOrders).toBe(2);
      expect(after.orders.byStatus).toEqual(base.orders.byStatus);
      expect(after.orders.awaitingShipment).toBe(base.orders.awaitingShipment);
      expect(after.revenue).toEqual(base.revenue);
    });

    it("a PAID test order stays out of the revenue and the live counts, stays test, and can be refunded through the gateway", async () => {
      const base = await summary();
      const providerOrderId = `or_${randomBytes(6).toString("hex")}`;
      fake.register(providerOrderId, { code: made.testOrderId, amountCents: made.testOrderTotal, method: "pix" });
      const paidResponse = await sendWebhook("order.paid", { id: providerOrderId });
      expect(paidResponse.status, await paidResponse.clone().text()).toBeLessThan(300);

      const paid = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), made.testOrderId));
      expect(paid).toMatchObject({ status: "paid", isTest: true });
      expect(paid.paidAt).not.toBeNull();
      const after = await summary();
      expect(after.revenue).toEqual(base.revenue);
      expect(after.orders.byStatus).toEqual(base.orders.byStatus);
      expect(after.orders.awaitingShipment).toBe(base.orders.awaitingShipment);
      expect(after.orders.testOrders).toBe(2);

      const refund = expectOk(await createRefundAction(refundInput(paid.id, { amountCents: 1000 })));
      expect(refund.refund).toMatchObject({ status: "succeeded", source: "gateway", amountCents: 1000 });
      expect(fake.canceledCents(providerOrderId)).toBe(1000);
      expect(parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), paid.id))).toMatchObject({ isTest: true, refundedCents: 1000 });
      expect((await summary()).revenue).toEqual(base.revenue);
    });

    it("staff-created orders stay live in a test store; going back to production warns, new orders are real and the test orders stay test", async () => {
      const staff = await newOrder(2500, 1, false);
      expect(staff.isTest).toBe(false);
      expect((await orders.list(tenantId(), { test: "only", limit: 100 })).total).toBe(2);
      expectOk(await cancelOrderAction(staff.id));

      const back = await saveKey("sk_live_");
      expect(back.modeNotice).toMatchObject({ tone: "warning", text: expect.stringContaining("A partir de agora os pedidos serão reais") });
      expect(await currentMode()).toBe("live");
      expect(await storeMode()).toBe("live");
      const real = await buy();
      expect(real.isTest).toBe(false);
      expect((await orderOf(real.reference)).isTest).toBe(false);
      expect(fake.paymentLinkCalls().at(-1)).toMatchObject({ sandboxKey: false });

      // History is never rewritten
      expect(parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), made.testOrderId)).isTest).toBe(true);
      expect((await orders.list(tenantId(), { test: "only", limit: 100 })).total).toBe(2);
      expect((await summary()).orders.testOrders).toBe(2);
    });
  });

  // ------------------------------------------------------------ AI access (authenticated MCP)

  const canSeedDb = Boolean(process.env.TEST_DATABASE_ADMIN_URL && process.env.TEST_PG_MODULE_DIR);
  type Query = (sql: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;
  /** Direct database access as the owner role, inside the tenant's RLS scope (optional, see README). */
  async function inTenantDb<T>(tenant: string, body: (query: Query) => Promise<T>): Promise<T> {
    const { Client } = createRequire(join(process.env.TEST_PG_MODULE_DIR!, "noop.js"))("pg") as {
      Client: new (options: { connectionString: string }) => { connect(): Promise<void>; query: Query; end(): Promise<void> };
    };
    const client = new Client({ connectionString: process.env.TEST_DATABASE_ADMIN_URL! });
    await client.connect();
    try {
      await client.query("begin");
      await client.query("select set_config('app.tenant_id', $1, true)", [tenant]);
      const result = await body(client.query.bind(client));
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      await client.end();
    }
  }
  const asOtherUser = async <T>(body: () => Promise<T>): Promise<T> => {
    runtime.token = process.env.TEST_ADMIN_BEARER_TOKEN;
    try {
      return await body();
    } finally {
      runtime.token = undefined;
    }
  };

  it("AI access: off by default; the owner turns it on and off (action) and the server state persists", async () => {
    const path = `/tenants/${tenantId()}/ai-access`;
    const raw = parse<AiAccess>(aiAccessResponseSchema, await apiFetch<unknown>(path, { tenantId: tenantId() }));
    expect(raw).toMatchObject({ enabled: false, updatedAt: null });
    if (raw.mcp.available) expect(raw.mcp.url).toMatch(/^https?:\/\/[^\s?#]+\/mcp$/);
    else expect(raw.mcp.url).toBeNull();
    if (process.env.TEST_MCP_URL) expect(raw.mcp).toEqual({ available: true, url: process.env.TEST_MCP_URL });

    const initial = await aiAccess.get(tenantId());
    expect(initial).toEqual(raw);
    expect(aiAccessState(initial)).toBe(raw.mcp.available ? "off" : "unavailable");
    expect(showsConnectEntry(initial)).toBe(false);

    const on = expectOk(await setAiAccessAction(true));
    expect(on).toMatchObject({ enabled: true, message: "Acesso por IA ligado." });
    const enabledNow = parse<AiAccess>(aiAccessResponseSchema, await apiFetch<unknown>(path, { tenantId: tenantId() }));
    expect(enabledNow).toMatchObject({ enabled: true, mcp: raw.mcp });
    expect(Date.now() - Date.parse(enabledNow.updatedAt!)).toBeLessThan(120_000);
    expect(showsConnectEntry(await aiAccess.get(tenantId()))).toBe(raw.mcp.available);

    // The instructions are built from the address the API reports, with nothing else interpolated
    if (enabledNow.mcp.url) {
      const guide = buildConnectGuide(enabledNow.mcp.url);
      expect(guide.url).toBe(enabledNow.mcp.url);
      expect(JSON.stringify(guide.clients)).toContain(enabledNow.mcp.url);
    }

    expectOk(await setAiAccessAction(true)); // idempotent
    const off = expectOk(await setAiAccessAction(false));
    expect(off).toMatchObject({ enabled: false, message: expect.stringContaining("desligado") });
    expect(await aiAccess.get(tenantId())).toMatchObject({ enabled: false });
    expect((await aiAccess.set(tenantId(), true)).enabled).toBe(true);
    expect((await aiAccess.set(tenantId(), false)).enabled).toBe(false);
  });

  it("AI access: bad bodies are 400, another company's id is 404, and the change is audited with before and after", async () => {
    const path = `/tenants/${tenantId()}/ai-access`;
    for (const body of [{ enabled: "yes" }, {}, { enabled: 1 }, { enabled: null }]) {
      expect((await apiError(apiFetch<unknown>(path, { method: "PATCH", tenantId: tenantId(), body }))).status, JSON.stringify(body)).toBe(400);
    }
    expect((await apiError(apiFetch<unknown>(`/tenants/${randomUUID()}/ai-access`, { tenantId: tenantId() }))).status).toBe(404);
    expect((await apiError(aiAccess.get("not-a-uuid"))).status).toBeGreaterThanOrEqual(400);
    expect(await aiAccess.get(tenantId())).toMatchObject({ enabled: false });

    const entries = parseList<AuditLog>(auditLogSchema, (await audit.list(tenantId(), { action: "tenant.ai_access", limit: 50 })).items);
    expect(entries.length).toBeGreaterThanOrEqual(5);
    expect(entries.every((entry) => entry.action === "tenant.ai_access_changed" && entry.actorType === "user" && entry.entityType === "tenant")).toBe(true);
    expect(actionLabel(entries[0]!.action)).toBe("Acesso por IA alterado");
    const turnedOn = entries.find((entry) => (entry.changes?.aiAccessEnabled as { after?: boolean } | undefined)?.after === true)!;
    expect(turnedOn.changes).toMatchObject({ aiAccessEnabled: { before: false, after: true } });
    expect(changeSummary(turnedOn.changes, "tenant").rows).toEqual([{ key: "aiAccessEnabled", label: "Acesso por IA", hasBefore: true, hasAfter: true, before: "Não", after: "Sim", truncated: false }]);
    expect(entityHref(turnedOn)).toBeNull();
  });

  it.skipIf(!process.env.TEST_ADMIN_BEARER_TOKEN)("AI access: only the owner — a non-member is refused", async () => {
    const refused = await asOtherUser(() => apiError(aiAccess.get(tenantId())));
    expect([403, 404]).toContain(refused.status);
    const refusedWrite = await asOtherUser(() => apiError(aiAccess.set(tenantId(), true)));
    expect([403, 404]).toContain(refusedWrite.status);
    expect(await aiAccess.get(tenantId())).toMatchObject({ enabled: false });
  });

  it.skipIf(!process.env.TEST_ADMIN_BEARER_TOKEN || !canSeedDb)("AI access: only the owner — admin, operator and support members get 403 from the API, and the dashboard hides and blocks it", async () => {
    const otherId = (await asOtherUser(() => account.me())).user.id;
    const addMember = (role: string) =>
      inTenantDb(tenantId(), (query) => query("insert into memberships (tenant_id, user_id, role) values ($1, $2, $3) on conflict (tenant_id, user_id) do update set role = excluded.role", [tenantId(), otherId, role]));
    try {
      for (const role of ["admin", "operator", "support"]) {
        await addMember(role);
        await asOtherUser(async () => {
          const read = await apiError(aiAccess.get(tenantId()));
          expect(read, `${role} GET`).toMatchObject({ status: 403, code: "forbidden" });
          expect(await apiError(aiAccess.set(tenantId(), true)), `${role} PATCH`).toMatchObject({ status: 403, code: "forbidden" });

          // The permission mirror agrees with the API, and the action refuses before calling it
          expect((await getSession()).role).toBe(role);
          expect((await getSession()).can("ai_access:manage")).toBe(false);
          const failure = expectFail(await setAiAccessAction(true));
          expect(failure).toMatchObject({ code: "forbidden", error: expect.stringMatching(/Somente o proprietário.*ligar/) });
        });
      }
      expect(await aiAccess.get(tenantId())).toMatchObject({ enabled: false });
    } finally {
      await inTenantDb(tenantId(), (query) => query("delete from memberships where tenant_id = $1 and user_id = $2", [tenantId(), otherId]));
    }
  });

  it("audit: the AI client actor type is a valid filter; an entry written by one is listed, labelled and exported", async () => {
    const none = await audit.list(tenantId(), { actorType: "mcp", limit: 5 });
    if (!canSeedDb) {
      expect(none.items).toEqual([]);
      return;
    }
    expect(none.total).toBe(0);
    const label = `c***@example.com via ContractClient-${suffix}`;
    await inTenantDb(tenantId(), (query) =>
      query(
        "insert into audit_logs (tenant_id, actor_type, actor_id, actor_label, action, entity_type, entity_id, summary, changes) values ($1, 'mcp', 'user_contract', $2, 'product.updated', 'product', $3, $4, $5::jsonb)",
        [tenantId(), label, s.product.id, "Product updated [MCP tool: update_product]", JSON.stringify({ name: { before: "A", after: "B" } })],
      ),
    );
    const page = await audit.list(tenantId(), { actorType: "mcp", limit: 5 });
    expect(page.total).toBe(1);
    const [entry] = parseList<AuditLog>(auditLogSchema, page.items);
    expect(entry).toMatchObject({ actorType: "mcp", actorLabel: label, action: "product.updated" });
    expect(actorDisplay(entry!)).toBe(label);
    expect(actorTypeLabel(entry!.actorType)).toBe("IA");
    expect(entityHref(entry!)).toBe(`/products/${s.product.id}`);
    expect((await audit.list(tenantId(), { actorType: "user", entityId: s.product.id, limit: 50 })).items.some((candidate) => candidate.id === entry!.id)).toBe(false);
    const csv = await (await audit.exportCsv(tenantId(), { actorType: "mcp" })).text();
    expect(csv).toContain("mcp");
    expect(csv).toContain(label);
  });

  // ------------------------------------------------------------ audit log

  it("audit log: shape, filters, totals, humanized actions for everything this scenario produced; CSV export", async () => {
    const me = await account.me();
    const page = await audit.list(tenantId(), { limit: 5 });
    const entries = parseList<AuditLog>(auditLogSchema, page.items);
    expect(entries).toHaveLength(5);
    expect(page.total).toBeGreaterThan(20);
    expect(entries.map((entry) => entry.occurredAt)).toEqual([...entries.map((entry) => entry.occurredAt)].sort().reverse());

    // Every action the API wrote in this scenario has a pt-BR label in the dashboard
    const everything = await audit.list(tenantId(), { limit: 200 });
    const unknown = [...new Set(everything.items.map((entry) => entry.action).filter((action) => !(action in AUDIT_ACTION_LABELS)))];
    expect(unknown, `actions without a pt-BR label: ${unknown.join(", ")}`).toEqual([]);
    expect(actionLabel("order.refund.requested")).not.toBe("order.refund.requested");

    // `changes` is field-level `{ field: { before?, after?, truncated? } }` + `redactedFields`: never the old flat shape
    for (const entry of everything.items) {
      for (const [field, value] of Object.entries(entry.changes ?? {})) {
        if (field === "redactedFields") {
          expect(Array.isArray(value) && value.every((name) => typeof name === "string"), `${entry.action}.redactedFields`).toBe(true);
          continue;
        }
        expect(typeof value === "object" && value !== null && !Array.isArray(value), `${entry.action}.${field} must be a { before, after } object`).toBe(true);
        expect(Object.keys(value as object).every((key) => ["before", "after", "truncated"].includes(key)), `${entry.action}.${field}`).toBe(true);
      }
      expect(Object.keys(entry.changes ?? {}).some((key) => /^previous[A-Z]/.test(key) || key === "fields"), entry.action).toBe(false);
    }
    const updates = everything.items.filter((entry) => /\.updated$/.test(entry.action) && entry.changes);
    expect(updates.length).toBeGreaterThan(0);
    for (const entry of updates) {
      const summary = changeSummary(entry.changes, entry.entityType);
      expect(summary.rows.length + summary.redacted.length, entry.action).toBeGreaterThan(0);
      // Updates carry both sides of what changed; context ids (`orderId` on a shipment) come with `after` only
      for (const row of summary.rows.filter((candidate) => !candidate.truncated && !/Id$/.test(candidate.key))) expect(row.hasBefore && row.hasAfter, `${entry.action}.${row.key}: an update carries both sides`).toBe(true);
    }
    const created = everything.items.find((entry) => entry.action === "store.created" && entry.changes);
    expect(created, "store.created has changes").toBeTruthy();
    expect(changeSummary(created!.changes, "store")).toMatchObject({ showBefore: false, showAfter: true });
    // Personal fields (e-mail, address, notes) change without their values being stored: only their names
    const personal = everything.items.filter((entry) => ((entry.changes?.redactedFields as string[] | undefined) ?? []).length > 0);
    expect(personal.length, "some entry has redactedFields (order address/notes or store contact)").toBeGreaterThan(0);
    expect(personal.flatMap((entry) => changeSummary(entry.changes, entry.entityType).redacted).length).toBeGreaterThan(0);
    const orderLogs = await audit.list(tenantId(), { action: "order.", limit: 100 });
    expect(orderLogs.total).toBeGreaterThan(5);
    expect(orderLogs.items.every((entry) => entry.action.startsWith("order."))).toBe(true);
    const refundLogs = parseList<AuditLog>(auditLogSchema, (await audit.list(tenantId(), { entityType: "refund", limit: 100 })).items);
    expect(refundLogs.length).toBeGreaterThanOrEqual(4);
    expect(refundLogs.map((entry) => entry.action)).toEqual(expect.arrayContaining(["order.refund.requested", "order.refund.succeeded"]));
    expect(refundLogs.find((entry) => entry.action === "order.refund.succeeded")!.changes).toMatchObject({ amountCents: { after: expect.any(Number) }, source: { after: expect.any(String) }, orderId: { after: expect.stringMatching(/^[0-9a-f-]{36}$/) } });
    expect(entityHref(refundLogs[0]!)).toMatch(/^\/orders\/[0-9a-f-]{36}$/); // the refund's order id sits in changes.orderId.after
    expect(entityHref({ ...refundLogs[0]!, entityType: "order", entityId: extra.order3.id })).toBe(`/orders/${extra.order3.id}`);

    const forOrder = await audit.list(tenantId(), { entityId: extra.order3.id });
    expect(forOrder.total).toBeGreaterThan(0);
    expect(forOrder.items.every((entry) => entry.entityId === extra.order3.id)).toBe(true);
    expect((await audit.list(tenantId(), { storeId: s.store.id, limit: 1 })).total).toBeGreaterThan(0);
    expect((await audit.list(tenantId(), { actorType: "user", limit: 1 })).total).toBeGreaterThan(0);
    expect((await audit.list(tenantId(), { actorType: "system", action: "order.", limit: 1 })).items.every((entry) => entry.actorType === "system")).toBe(true);
    expect((await audit.list(tenantId(), { actor: me.user.id, limit: 1 })).total).toBeGreaterThan(0);
    expect((await audit.list(tenantId(), { actor: randomUUID(), limit: 1 })).total).toBe(0);

    const second = await audit.list(tenantId(), { limit: 2, offset: 2 });
    expect(second.total).toBe(page.total);
    expect(second.items[0]!.id).toBe(page.items[2]!.id);

    // Date filters: whole days in Brasília time, built the way the screen builds them
    const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const around = toAuditApiFilters(parseAuditFilterForm({ from: day(-1), to: day(1) }));
    expect((await audit.list(tenantId(), { ...around, limit: 1 })).total).toBeGreaterThanOrEqual(page.total ?? 0);
    const future = toAuditApiFilters(parseAuditFilterForm({ from: day(3) }));
    expect((await audit.list(tenantId(), { ...future, limit: 1 })).total).toBe(0);
    expect((await apiError(audit.list(tenantId(), { from: "ontem" }))).status).toBe(400);

    // CSV export, raw and through the route handler (the bearer never goes to the browser)
    const raw = await audit.exportCsv(tenantId(), { action: "order." });
    expect(raw.status).toBe(200);
    expect(raw.headers.get("content-type")).toMatch(/text\/csv/);
    const rawText = await raw.text();
    expect(rawText.split("\n").length).toBeGreaterThan(3);
    expect(rawText).toContain("order.");

    const exported = await exportActivityCsv(new NextRequest("http://localhost:3000/activity/export?action=order."));
    expect(exported.status).toBe(200);
    expect(exported.headers.get("content-type")).toMatch(/text\/csv/);
    expect(exported.headers.get("cache-control")).toBe("no-store");
    expect(exported.headers.has("authorization")).toBe(false);
    expect(await exported.text()).toContain("order.");
    expect((await apiError(audit.exportCsv(randomUUID()))).status).toBeGreaterThanOrEqual(400);
  });

  // ------------------------------------------------------------ platform admin back-office

  const asAdmin = async <T>(body: () => Promise<T>): Promise<T> => {
    runtime.token = process.env.TEST_ADMIN_BEARER_TOKEN;
    try {
      return await body();
    } finally {
      runtime.token = undefined;
    }
  };
  const adminEnabled = Boolean(process.env.TEST_ADMIN_BEARER_TOKEN);

  it.skipIf(!adminEnabled)("a regular user is not an admin: the API refuses, the gate answers like a 404 and no action runs", async () => {
    const refused = await apiError(admin.overview());
    expect([403, 404]).toContain(refused.status);
    expect(classifyAdminProbe(refused)).toBe("not_admin");
    await expect(requireAdmin()).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(setTenantSuspensionAction(tenantId(), true, "Tentativa indevida")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(retryAiJobAction(randomUUID())).rejects.toThrow("NEXT_NOT_FOUND");
    expect((await orders.list(tenantId())).total).toBeGreaterThan(0); // the tenant is untouched
  });

  it.skipIf(!adminEnabled)("admin reads: overview, tenants (q/status/plan/paging + total), tenant detail, audit, AI jobs, domains, fee periods", async () => {
    await asAdmin(async () => {
      const overview = parse<AdminOverview>(adminOverviewSchema, await admin.overview());
      expect(overview.tenants.total).toBeGreaterThanOrEqual(1);
      expect(overview.tenants.byStatus.active).toBeGreaterThanOrEqual(1);
      expect(await requireAdmin()).toMatchObject({ tenants: { total: overview.tenants.total } });

      // The back-office never sends a tenant header (the cookie is set here, and the API refuses the header)
      expect(tenantId()).toBeTruthy();
      expect((await apiError(apiFetch<unknown>("/admin/overview", { tenantId: tenantId() }))).status).toBe(400);

      const found = await admin.tenants({ q: s.tenant.name });
      const rows = parseList<AdminTenantRow>(adminTenantRowSchema, found.items);
      expect(rows.find((row) => row.id === tenantId())).toMatchObject({ name: s.tenant.name, status: "active" });
      expect(rows.find((row) => row.id === tenantId())!.stores).toBeGreaterThanOrEqual(1);
      expect(found.total).toBeGreaterThanOrEqual(1);
      expect((await admin.tenants({ q: `no-such-${suffix}-${suffix}` })).items).toEqual([]);
      expect((await admin.tenants({ status: "suspended", q: s.tenant.name })).items).toEqual([]);
      const paged = await admin.tenants({ limit: 1, offset: 0 });
      expect(paged.items).toHaveLength(1);
      expect(paged.total).toBeGreaterThanOrEqual(1);
      expect((await apiError(admin.tenants({ status: "nope" }))).status).toBe(400);

      const detail = parse<AdminTenantDetail>(adminTenantDetailSchema, await admin.tenant(tenantId()));
      expect(detail.tenant).toMatchObject({ id: tenantId(), name: s.tenant.name, status: "active", suspendedReason: null });
      expect(detail.members.map((member) => member.role)).toContain("owner");
      expect(detail.stores.map((store) => store.id)).toContain(s.store.id);
      // Test mode in the back-office: the store's mode (live after the "store test mode" steps, else the sandbox key the credentials step left) and its test orders
      expect(detail.stores.find((store) => store.id === s.store.id)).toMatchObject({ paymentsMode: process.env.TEST_FAKE_PAGARME_PORT ? "live" : "test", testOrders: testMode.testOrders });
      expect(detail.testOrders).toBe(testMode.testOrders);
      expect(overview.orders.testLast7d).toBeGreaterThanOrEqual(testMode.testOrders);
      expect(detail.usage.stores.used).toBeGreaterThanOrEqual(1);
      expect(detail.gmvByMonth.reduce((sum, month) => sum + month.orders, 0)).toBeGreaterThan(0);
      expect(gmvBars(detail.gmvByMonth).length).toBe(detail.gmvByMonth.length);
      expect((await apiError(admin.tenant(randomUUID()))).status).toBe(404);
      expect((await apiError(admin.tenant("not-a-uuid"))).status).toBe(400);
      expect(detail.plan.source).toBe(detail.planGrant ? "grant" : detail.subscription ? detail.plan.source : "default");
      const grants = parse<AdminTenantPlanGrants>(adminTenantPlanGrantsSchema, await admin.planGrants(tenantId()));
      expect(grants.active?.id ?? null).toBe(detail.planGrant?.id ?? null);
      expect((await apiError(admin.planGrants(randomUUID()))).status).toBe(404);

      const trail = await admin.auditLogs({ tenantId: tenantId(), action: "order.", limit: 5 });
      expect(parseList<AdminAuditLog>(adminAuditLogSchema, trail.items).every((entry) => entry.tenantId === tenantId())).toBe(true);
      expect(trail.total).toBeGreaterThan(0);
      const viewed = await admin.auditLogs({ action: "admin.tenant.viewed", limit: 5 });
      expect(viewed.total).toBeGreaterThan(0); // reading a tenant is itself audited
      expect(parseList<AdminAuditLog>(adminAuditLogSchema, viewed.items)[0]).toMatchObject({ actorType: "platform_admin" });

      for (const status of [undefined, "failed", "dead"]) parseList<AdminAiJob>(adminAiJobSchema, (await admin.aiJobs({ status })).items);
      expect((await apiError(admin.aiJobs({ status: "nope" }))).status).toBe(400);
      const retry = await retryAiJobAction(randomUUID());
      expect(retry.ok).toBe(false);
      expect((retry as ActionFailure).code).toBe("not_found");

      for (const status of [undefined, "pending", "failed", "active"]) parseList<AdminDomain>(adminDomainSchema, (await admin.domains({ status })).items);
      for (const status of [undefined, "invoiced", "paid", "overdue"]) parseList<AdminFeePeriod>(adminFeePeriodSchema, (await admin.feePeriods({ status })).items);
      for (const status of [undefined, "pending", "succeeded", "failed"]) parseList<AdminRefund>(adminRefundSchema, (await admin.refunds({ status })).items);
      expect((await apiError(admin.feePeriods({ status: "nope" }))).status).toBe(400);

      const plans = parseList<AdminPlan>(adminPlanSchema, (await admin.plans()).items);
      expect(plans.filter((plan) => plan.isDefault)).toHaveLength(1);
      expect(parse<AdminPlan>(adminPlanSchema, await admin.plan(plans[0]!.id)).id).toBe(plans[0]!.id);
      expect((await apiError(admin.plan(randomUUID()))).status).toBe(404);
    });
  });

  // ------------------------------------------------------------ admin: pending refunds (resolve)

  /** Ages a refund in the database so it counts as stuck (15+ minutes). Needs a direct database URL (optional, see README). */
  const canAgeRefunds = Boolean(process.env.TEST_DATABASE_ADMIN_URL && process.env.TEST_PG_MODULE_DIR);
  async function ageRefund(refundId: string) {
    const { Client } = createRequire(join(process.env.TEST_PG_MODULE_DIR!, "noop.js"))("pg") as {
      Client: new (options: { connectionString: string }) => { connect(): Promise<void>; query(sql: string, values: unknown[]): Promise<unknown>; end(): Promise<void> };
    };
    const client = new Client({ connectionString: process.env.TEST_DATABASE_ADMIN_URL! });
    await client.connect();
    try {
      await client.query("update refunds set created_at = now() - interval '20 minutes' where id = $1", [refundId]);
    } finally {
      await client.end();
    }
  }

  describe.skipIf(!process.env.TEST_FAKE_PAGARME_PORT || !adminEnabled)("admin: pending refunds (fake Pagar.me)", () => {
    let fake: FakePagarme;
    let webhook: SaveCredentialsResult;
    const stuck = {} as { orderId: string; refundId: string };

    beforeAll(async () => {
      fake = await startFakePagarme(Number(process.env.TEST_FAKE_PAGARME_PORT));
      webhook = expectOk(await savePaymentCredentialsAction(null, fd({ storeId: s.store.id, secretKey: `sk_live_${randomBytes(12).toString("hex")}` }))).webhook;
    });
    afterAll(async () => {
      await fake?.close();
    });

    /** A pix order paid at the gateway whose refund the gateway accepted but never confirmed: `pending`. */
    const pendingRefund = async (totalCents: number) => {
      const order = await newOrder(totalCents, 1, false);
      const providerOrderId = `or_${randomBytes(6).toString("hex")}`;
      fake.register(providerOrderId, { code: order.id, amountCents: totalCents, method: "pix" });
      const paid = await fetch(`${process.env.API_URL}/webhooks/pagarme/${s.store.id}`, {
        method: "POST",
        headers: { authorization: `Basic ${Buffer.from(`${webhook.webhookUsername}:${webhook.webhookPassword}`).toString("base64")}`, "content-type": "application/json" },
        body: JSON.stringify({ id: randomUUID(), type: "order.paid", data: { id: providerOrderId } }),
      });
      expect(paid.status, await paid.clone().text()).toBeLessThan(300);
      fake.setRefundMode("pending");
      try {
        const result = expectOk(await createRefundAction(refundInput(order.id, { amountCents: totalCents })));
        expect(result.refund.status).toBe("pending");
        return { orderId: order.id, refundId: result.refund.id };
      } finally {
        fake.setRefundMode("ok");
      }
    };

    it("the admin queue lists it (with the total) as not yet resolvable; resolving too early or with bad input is mapped", async () => {
      Object.assign(stuck, await pendingRefund(6000));
      await asAdmin(async () => {
        const queue = await admin.refunds({ status: "pending", limit: 100 });
        const row = parseList<AdminRefund>(adminRefundSchema, queue.items).find((refund) => refund.id === stuck.refundId)!;
        expect(row).toMatchObject({ tenantId: tenantId(), orderId: stuck.orderId, amountCents: 6000, status: "pending", source: "gateway", resolvable: false });
        expect(queue.total).toBeGreaterThanOrEqual(1);
        expect(parseList<AdminRefund>(adminRefundSchema, (await admin.refunds({ limit: 100 })).items).some((refund) => refund.id === stuck.refundId)).toBe(true); // default = pending
        expect(minutesUntilResolvable(row.createdAt)).toBeGreaterThan(0);

        const young = expectFail(await resolveRefundAction(stuck.refundId, "succeeded", "Conferi no painel"));
        expect(young.code).toBe("business_rule_violation");
        expect(young.error, young.error).toMatch(/15 minutos/);
        expect((await apiError(admin.resolveRefund(stuck.refundId, { outcome: "maybe" as never, note: "Conferi" }))).status).toBe(400);
        expect((await apiError(admin.resolveRefund(stuck.refundId, { outcome: "succeeded", note: "ab" }))).status).toBe(400);
        expect((await apiError(admin.resolveRefund(randomUUID(), { outcome: "succeeded", note: "Conferi" }))).status).toBe(404);
        expect((await apiError(admin.resolveRefund("not-a-uuid", { outcome: "succeeded", note: "Conferi" }))).status).toBe(400);
        expect(expectFail(await resolveRefundAction(stuck.refundId, "succeeded", "ab")).fieldErrors).toHaveProperty("note");
        expect((await apiError(admin.refunds({ status: "nope" }))).status).toBe(400);
        const notFound = expectFail(await resolveRefundAction(randomUUID(), "succeeded", "Conferi"));
        expect(notFound.code).toBe("not_found");
      });
      // Nothing changed on the tenant side, and a tenant user cannot reach the queue
      expect((await orders.get(tenantId(), stuck.orderId)).refundedCents).toBe(0);
      expect([403, 404]).toContain((await apiError(admin.refunds())).status);
      expect([403, 404]).toContain((await apiError(admin.resolveRefund(stuck.refundId, { outcome: "succeeded", note: "Conferi" }))).status);
    });

    it.skipIf(!canAgeRefunds)("resolving a stuck refund as succeeded updates the order and payment; a repeat replays; the opposite outcome is a 409", async () => {
      await ageRefund(stuck.refundId);
      await asAdmin(async () => {
        const row = parseList<AdminRefund>(adminRefundSchema, (await admin.refunds({ status: "pending", limit: 100 })).items).find((refund) => refund.id === stuck.refundId)!;
        expect(row.resolvable).toBe(true);

        const note = "Conferido no painel da Pagar.me: estorno realizado";
        const first = expectOk(await resolveRefundAction(stuck.refundId, "succeeded", note));
        expect(first).toMatchObject({ replayed: false, message: expect.stringMatching(/marcado como concluído/) });
        expect(parse<AdminResolvedRefund>(adminResolvedRefundSchema, first.refund)).toMatchObject({ status: "succeeded", tenantId: tenantId(), failureCode: null });

        const replay = expectOk(await resolveRefundAction(stuck.refundId, "succeeded", note));
        expect(replay).toMatchObject({ replayed: true, message: expect.stringMatching(/nada mudou/) });
        const opposite = expectFail(await resolveRefundAction(stuck.refundId, "failed", "Mudei de ideia"));
        expect(opposite).toMatchObject({ code: "conflict", error: expect.stringMatching(/já foi finalizado/) });

        const done = await admin.refunds({ status: "succeeded", limit: 100 });
        expect(parseList<AdminRefund>(adminRefundSchema, done.items).some((refund) => refund.id === stuck.refundId)).toBe(true);
        expect(parseList<AdminRefund>(adminRefundSchema, (await admin.refunds({ status: "pending", limit: 100 })).items).some((refund) => refund.id === stuck.refundId)).toBe(false);
      });

      const detail = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), stuck.orderId));
      expect(detail.refundedCents).toBe(6000);
      expect((await orders.listPayments(tenantId(), stuck.orderId))[0]!.status).toBe("refunded");
      const listed = (await orders.list(tenantId(), { limit: 100 })).items.find((order) => order.id === stuck.orderId)!;
      expect(listed.refundedCents).toBe(6000); // the list carries it now: the badge and the net render
      const history = parseList<Refund>(refundSchema, await orders.listRefunds(tenantId(), stuck.orderId));
      expect(refundSummary(detail, history)).toMatchObject({ refundedCents: 6000, pendingCents: 0, remainingCents: 0, netCents: 0 });

      // The tenant's own trail records who closed it and why (field-level changes)
      const trail = parseList<AuditLog>(auditLogSchema, (await audit.list(tenantId(), { action: "admin.refund.resolved", entityId: stuck.refundId })).items);
      expect(trail).toHaveLength(1);
      expect(trail[0]).toMatchObject({ actorType: "platform_admin", entityType: "refund" });
      expect(trail[0]!.changes).toMatchObject({
        status: { before: "pending", after: "succeeded" },
        refundedCents: { before: 0, after: 6000 },
        resolutionNote: { after: expect.stringContaining("Conferido no painel") },
      });
      expect(changeSummary(trail[0]!.changes, "refund").rows.map((row) => row.label)).toEqual(expect.arrayContaining(["Status", "Total reembolsado", "Nota da resolução"]));
      expect(entityHref(trail[0]!)).toBe(`/orders/${stuck.orderId}`);
      expect(actionLabel("admin.refund.resolved")).toBe("Reembolso pendente resolvido pela plataforma");
    });

    it.skipIf(!canAgeRefunds)("resolving as failed frees the amount: the note becomes the failure reason and the tenant can refund again", async () => {
      const failed = await pendingRefund(4000);
      await ageRefund(failed.refundId);
      await asAdmin(async () => {
        const result = expectOk(await resolveRefundAction(failed.refundId, "failed", "Não consta estorno no painel da Pagar.me"));
        expect(result.refund).toMatchObject({ status: "failed", failureCode: "admin_resolved", failureMessage: "Não consta estorno no painel da Pagar.me" });
        expect(result.message).toMatch(/não realizado/);
      });
      const detail = parse<OrderDetail>(orderDetailSchema, await orders.get(tenantId(), failed.orderId));
      expect(detail.refundedCents).toBe(0);
      const history = parseList<Refund>(refundSchema, await orders.listRefunds(tenantId(), failed.orderId));
      expect(history[0]).toMatchObject({ status: "failed", failureCode: "admin_resolved" });
      expect(refundSummary(detail, history)).toMatchObject({ pendingCents: 0, remainingCents: 4000 });
      expect(canOfferRefund(detail, true, history)).toBe(true);
      expectOk(await createRefundAction(refundInput(failed.orderId, { amountCents: 4000 })));
      expect((await orders.get(tenantId(), failed.orderId)).refundedCents).toBe(4000);
    });
  });

  // ------------------------------------------------------------ suspended tenant

  it.skipIf(!adminEnabled)("suspension: the reason is required; tenant routes answer tenant_suspended except billing; unsuspending restores everything", async () => {
    const id = tenantId();
    try {
      const noReason = await asAdmin(() => setTenantSuspensionAction(id, true, "  "));
      expect(expectFail(noReason).fieldErrors).toHaveProperty("reason");

      const suspended = expectOk(await asAdmin(() => setTenantSuspensionAction(id, true, "Chargeback em disputa")));
      expect(suspended.status).toBe("suspended");
      const twice = expectFail(await asAdmin(() => setTenantSuspensionAction(id, true, "De novo")));
      expect(twice).toMatchObject({ code: "conflict", error: "Esta empresa já está suspensa." });

      // The tenant's own side (regular token)
      for (const call of [() => orders.list(id), () => dashboard.summary(id), () => stores.list(id)]) {
        const blocked = await apiError(call());
        expect(blocked).toMatchObject({ status: 403, code: "tenant_suspended" });
        expect(isTenantSuspended(blocked)).toBe(true);
        expect(friendlyError(blocked).message).toMatch(/suspensa/i);
        // The reason the admin wrote and the date travel in error.details, as plain text
        expect(suspensionInfo(blocked)).toEqual({ reason: "Chargeback em disputa", suspendedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
        expect(Date.parse(suspensionInfo(blocked).suspendedAt!)).toBeLessThanOrEqual(Date.now() + 5_000);
      }
      const action = expectFail(await markOrderPaidAction(randomUUID()));
      expect(action.code).toBe("tenant_suspended");
      expect(expectFail(await createProductAction(null, fd({ sku: `SUSP-${suffix}`, name: "Bloqueado", retailPriceCents: 1000, imageUrls: "[]" }))).code).toBe("tenant_suspended");
      parse<BillingOverview>(billingOverviewSchema, await billing.overview(id)); // the one route that stays open
      expect((await account.me()).tenants.map((tenant) => tenant.tenantId)).toContain(id);
      const session = await getSession();
      expect(session.tenant.tenantId).toBe(id);

      await asAdmin(async () => {
        const detail = parse<AdminTenantDetail>(adminTenantDetailSchema, await admin.tenant(id));
        expect(detail.tenant).toMatchObject({ status: "suspended", suspendedReason: "Chargeback em disputa" });
        expect(detail.tenant.suspendedAt).not.toBeNull();
        expect((await admin.tenants({ status: "suspended", q: s.tenant.name })).items.map((row) => row.id)).toContain(id);
        expect((await admin.overview()).tenants.byStatus.suspended).toBeGreaterThanOrEqual(1);
      });
    } finally {
      const restored = await asAdmin(() => setTenantSuspensionAction(id, false, "Regularizado"));
      if (!restored.ok && restored.code !== "conflict") throw new Error(`could not unsuspend: ${restored.error}`);
    }

    expect((await orders.list(id)).total).toBeGreaterThan(0);
    const again = expectFail(await asAdmin(() => setTenantSuspensionAction(id, false, "Sem suspensão")));
    expect(again).toMatchObject({ code: "conflict", error: "Esta empresa não está suspensa." });
    await asAdmin(async () => {
      const actions = (await admin.auditLogs({ tenantId: id, action: "tenant.", limit: 20 })).items.map((entry) => entry.action);
      expect(actions).toEqual(expect.arrayContaining(["tenant.suspended", "tenant.unsuspended"]));
    });
  });

  // ------------------------------------------------------------ cross-cutting error mapping

  it("error mapping: 404, 400, 403 (foreign tenant), 401 (bad token) and the friendly messages", async () => {
    const notFound = await apiError(orders.get(tenantId(), randomUUID()));
    expect(notFound).toMatchObject({ status: 404, code: "not_found" });
    expect(friendlyError(notFound).message).toBe("Registro não encontrado.");
    await expect(orNotFound(orders.get(tenantId(), randomUUID()))).rejects.toThrow("NEXT_NOT_FOUND");

    const badId = await apiError(orders.get(tenantId(), "not-a-uuid"));
    expect(badId).toMatchObject({ status: 400, code: "validation_error" });

    const foreign = await apiError(orders.list(randomUUID()));
    expect([403, 404]).toContain(foreign.status);
    expect(friendlyError(foreign).message).toMatch(/permissão|não encontrado/i);
    expect((await apiError(orders.list("not-a-uuid"))).status).toBe(400);

    runtime.token = "not-a-valid-jwt";
    try {
      const unauthenticated = await apiError(account.me());
      expect(unauthenticated).toMatchObject({ status: 401, code: "unauthenticated" });
      expect(friendlyError(unauthenticated).message).toMatch(/sessão expirou/);
    } finally {
      runtime.token = undefined;
    }

    // Actions never leak raw errors: a foreign order id is a mapped failure, not an exception
    const failure = expectFail(await markOrderPaidAction(randomUUID()));
    expect(failure.code).toBe("not_found");
    expect(failure.error).toBe("Registro não encontrado.");
  });
});
