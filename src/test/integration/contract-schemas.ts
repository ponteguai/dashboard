import { z } from "zod";

/**
 * Runtime schemas of the API responses, used by the live contract test. They are deliberately tolerant of extra fields
 * (the API may add some) but strict about the fields the dashboard reads; `parse<T>(schema, value)` in the test also
 * forces each schema's output to be assignable to the TypeScript type used by `src/lib/api`.
 */

const iso = z.string().refine((value) => !Number.isNaN(Date.parse(value)), "not an ISO date");
const nullableString = z.string().nullable();
const cents = z.number().int().min(0);
const uuid = z.guid();

export const meSchema = z.object({
  user: z.object({ id: uuid, email: nullableString, emailVerified: z.boolean(), name: nullableString }),
  tenants: z.array(z.object({ tenantId: uuid, tenantName: z.string(), role: z.enum(["owner", "admin", "operator", "support"]) })),
});

export const tenantSchema = z.object({ id: uuid, name: z.string(), createdAt: iso });

export const storeSchema = z.object({
  id: uuid,
  tenantId: uuid,
  name: z.string(),
  slug: z.string(),
  status: z.enum(["active", "suspended"]),
  description: nullableString,
  logoUrl: nullableString,
  primaryColor: nullableString,
  contactEmail: nullableString,
  contactPhone: nullableString,
  externalFrontendUrl: z.string().nullable(),
  allowedOrigins: z.array(z.string()),
  notifyBuyersOnShipment: z.boolean(),
  notifyBuyersOnRefund: z.boolean(),
  notifyBuyersWhatsappOnOrder: z.boolean(),
  notifyBuyersWhatsappOnShipment: z.boolean(),
  notifyBuyersWhatsappOnRefund: z.boolean(),
  notifyBuyersWhatsappOnUnpaid: z.boolean(),
  handoffAlertPhone: z.string().nullable(),
  notifyBuyersReviewEmail: z.boolean(),
  notifyBuyersReviewWhatsapp: z.boolean(),
  banners: z.array(
    z.object({
      id: z.string(),
      imageUrl: z.string(),
      mobileImageUrl: z.string().nullable(),
      alt: z.string(),
      title: nullableString,
      text: nullableString,
      ctaLabel: nullableString,
      link: nullableString,
      tone: z.enum(["dark", "light"]),
      position: z.enum(["left", "right"]),
      active: z.boolean(),
      startsAt: z.string().nullable(),
      endsAt: z.string().nullable(),
    }),
  ),
  paymentsMode: z.enum(["test", "live", "none"]),
  createdAt: iso,
});

export const uploadTicketSchema = z.object({
  uploadUrl: z.url(),
  method: z.literal("PUT"),
  headers: z.record(z.string(), z.string()),
  publicUrl: z.url(),
  expiresAt: iso,
  maxBytes: z.number().int().positive(),
});

export const productSchema = z.object({
  id: uuid,
  tenantId: uuid,
  sku: z.string(),
  name: z.string(),
  description: nullableString,
  brand: nullableString,
  tags: z.array(z.string()),
  retailPriceCents: cents,
  wholesalePriceCents: cents.nullable(),
  active: z.boolean(),
  imageUrls: z.array(z.string()),
  createdAt: iso,
});

const catalogFacetSchema = z.object({ name: z.string(), productCount: z.number().int().min(1) });
export const catalogFacetsSchema = z.object({ brands: z.array(catalogFacetSchema), tags: z.array(catalogFacetSchema) });

export const adminStoreProductSchema = z.object({
  productId: uuid,
  sku: z.string(),
  name: z.string(),
  productActive: z.boolean(),
  visible: z.boolean(),
  priceCents: cents.nullable(),
  effectivePriceCents: cents,
  position: z.number().int(),
});

export const customerSchema = z.object({
  id: uuid,
  tenantId: uuid,
  name: z.string(),
  phone: nullableString,
  email: nullableString,
  kind: z.enum(["retail", "wholesale"]),
  erasedAt: iso.nullable(),
  createdAt: iso,
});

export const customerErasureSchema = z.object({
  customerId: uuid,
  erasedAt: iso,
  erased: z.object({
    orders: z.number().int().min(0),
    shipments: z.number().int().min(0),
    orderRequests: z.number().int().min(0),
    conversations: z.number().int().min(0),
    messages: z.number().int().min(0),
  }),
});

/** The LGPD export is only streamed as a file by the dashboard; the schema still checks the whole documented shape. */
export const customerDataExportSchema = z.object({
  generatedAt: iso,
  customer: z.object({ id: uuid, name: z.string(), phone: nullableString, email: nullableString, kind: z.string(), createdAt: iso }),
  orders: z.array(
    z.object({
      id: uuid,
      storeId: uuid,
      status: z.string(),
      isTest: z.boolean(),
      totalCents: cents,
      refundedCents: cents,
      notes: nullableString,
      shippingAddress: z.unknown(),
      createdAt: iso,
      paidAt: iso.nullable(),
      items: z.array(z.object({ description: z.string(), quantity: z.number().int(), unitPriceCents: cents })),
      shipments: z.array(
        z.object({
          carrier: nullableString,
          trackingCode: nullableString,
          status: z.string(),
          estimatedDeliveryDate: nullableString,
          contactName: nullableString,
          contactPhone: nullableString,
          notes: nullableString,
          events: z.array(z.object({ occurredAt: iso, status: nullableString, description: z.string(), location: nullableString })),
        }),
      ),
      payments: z.array(z.object({ provider: z.string(), status: z.string(), amountCents: cents, createdAt: iso })),
      refunds: z.array(z.object({ status: z.string(), amountCents: cents, reason: z.string(), createdAt: iso })),
    }),
  ),
  orderRequests: z.array(z.object({ createdAt: iso, status: z.string(), contactName: nullableString, items: z.unknown(), notes: nullableString })),
  conversations: z.array(
    z.object({
      startedAt: iso,
      contactName: nullableString,
      messages: z.array(z.object({ at: iso, direction: z.enum(["in", "out"]), sender: z.enum(["contact", "agent", "staff"]), text: z.string() })),
    }),
  ),
});

export const shippingAddressSchema = z.object({
  recipientName: z.string(),
  postalCode: z.string().regex(/^\d{8}$/),
  street: z.string(),
  number: z.string(),
  complement: nullableString,
  neighborhood: z.string(),
  city: z.string(),
  state: z.string().regex(/^[A-Z]{2}$/),
});

const orderStatus = z.enum(["pending_payment", "paid", "in_fulfillment", "completed", "cancelled"]);
const shipmentStatus = z.enum(["pending", "posted", "in_transit", "delivered", "failed", "cancelled"]);

export const shipmentSchema = z.object({
  id: uuid,
  carrier: nullableString,
  carrierCode: nullableString,
  trackingCode: nullableString,
  trackingUrl: z.url().nullable(),
  status: shipmentStatus,
  estimatedDeliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  contactName: nullableString,
  contactPhone: nullableString,
  notes: nullableString,
  items: z.array(z.object({ orderItemId: uuid, quantity: z.number().int().min(1) })),
  createdAt: iso,
  updatedAt: iso,
});

export const orderSchema = z.object({
  id: uuid,
  tenantId: uuid,
  storeId: uuid,
  customerId: uuid,
  status: orderStatus,
  totalCents: cents,
  refundedCents: cents,
  isTest: z.boolean(),
  notes: nullableString,
  shippingAddress: shippingAddressSchema.nullable(),
  items: z.array(
    z.object({ id: uuid, productId: uuid.nullable(), description: z.string(), quantity: z.number().int().min(1), unitPriceCents: cents }),
  ),
  shipments: z.array(shipmentSchema),
  paidAt: iso.nullable(),
  createdAt: iso,
  updatedAt: iso,
});

export const orderDetailSchema = orderSchema.extend({
  customer: z.object({ id: uuid, name: z.string(), phone: nullableString, email: nullableString, kind: z.enum(["retail", "wholesale"]) }).nullable(),
  store: z.object({ id: uuid, name: z.string(), slug: z.string() }).nullable(),
});

export const orderSummarySchema = z.object({
  id: uuid,
  storeId: uuid,
  storeName: z.string(),
  customerId: uuid,
  customerName: z.string(),
  status: orderStatus,
  totalCents: cents,
  refundedCents: cents,
  isTest: z.boolean(),
  paidAt: iso.nullable(),
  createdAt: iso,
});

export const paymentSchema = z.object({
  id: uuid,
  orderId: uuid,
  storeId: uuid,
  provider: z.literal("pagarme"),
  providerLinkId: nullableString,
  providerOrderId: nullableString,
  checkoutUrl: nullableString,
  status: z.enum(["pending", "paid", "failed", "canceled", "refunded"]),
  amountCents: cents,
  expiresAt: iso.nullable(),
  createdAt: iso,
  updatedAt: iso,
});

export const domainSchema = z.object({
  id: uuid,
  tenantId: uuid,
  storeId: uuid,
  hostname: z.string(),
  status: z.enum(["pending", "active", "failed"]),
  statusReason: nullableString,
  provider: z.enum(["vercel", "development"]),
  providerId: nullableString,
  dnsInstructions: z.array(z.object({ type: z.enum(["CNAME", "A", "TXT"]), host: z.string(), value: z.string(), purpose: z.string() })),
  verifiedAt: iso.nullable(),
  createdAt: iso,
  updatedAt: iso,
});

export const credentialStatusSchema = z.object({
  configured: z.boolean(),
  provider: z.literal("pagarme"),
  mode: z.enum(["test", "live"]).nullable(),
  publicKey: nullableString,
  webhookUsername: nullableString,
  updatedAt: iso.nullable(),
});

export const saveCredentialsSchema = z.object({
  storeId: uuid,
  provider: z.literal("pagarme"),
  mode: z.enum(["test", "live"]),
  publicKey: nullableString,
  webhookUsername: z.string().min(4),
  webhookPassword: z.string().min(20),
  webhookUrl: nullableString,
  updatedAt: iso,
});

export const memberSchema = z.object({
  id: uuid,
  tenantId: uuid,
  userId: uuid,
  role: z.enum(["owner", "admin", "operator", "support"]),
  createdAt: iso,
  email: nullableString,
  name: nullableString,
});

export const invitationSchema = z.object({
  id: uuid,
  email: z.string(),
  role: z.enum(["admin", "operator", "support"]),
  expiresAt: iso,
  createdAt: iso,
});

export const createdInvitationSchema = invitationSchema.extend({ token: z.string().min(20) });

const planLimit = z.number().int().nullable();
const planLimits = z.object({ stores: planLimit, members: planLimit, channels: planLimit, agents: planLimit, aiRepliesPerMonth: planLimit });
export const planSchema = z.object({
  key: z.string(),
  name: z.string(),
  monthlyPriceCents: cents,
  feeBps: z.number().int().min(0),
  limits: planLimits,
  purchasable: z.boolean(),
});

export const billingOverviewSchema = z.object({
  enabled: z.boolean(),
  plans: z.array(planSchema).min(1),
  currentPlan: planSchema,
  planSource: z.enum(["grant", "subscription", "default"]),
  grant: z.object({ planKey: z.string(), startsAt: iso, expiresAt: iso.nullable() }).nullable(),
  subscription: z
    .object({
      status: z.enum(["none", "incomplete", "incomplete_expired", "trialing", "active", "past_due", "canceled", "unpaid", "paused"]),
      planKey: nullableString,
      startedAt: iso.nullable(),
      currentPeriodEnd: iso.nullable(),
      cancelAtPeriodEnd: z.boolean(),
    })
    .nullable(),
  usage: z.object({
    stores: z.number().int().min(0),
    members: z.number().int().min(0),
    channels: z.number().int().min(0),
    agents: z.number().int().min(0),
    aiReplies: z.number().int().min(0),
  }),
  monthlyPeriod: z.object({ start: iso, end: iso }),
  upcomingFee: z
    .object({ periodStart: iso, revenueCents: cents, feeBps: z.number().int(), estimatedFeeCents: cents, renewsAt: iso.nullable() })
    .nullable(),
});

export const feePeriodSchema = z.object({
  id: uuid,
  stripeInvoiceId: z.string(),
  kind: z.enum(["renewal", "final"]),
  periodStart: iso,
  periodEnd: iso,
  revenueCents: cents,
  feeBps: z.number().int(),
  feeCents: cents,
  currency: nullableString,
  status: z.enum(["invoiced", "paid", "waived"]),
  createdAt: iso,
  updatedAt: iso,
});

export const agentSchema = z.object({
  id: uuid,
  name: z.string(),
  systemPrompt: z.string(),
  model: nullableString,
  temperature: z.number().min(0).max(1),
  enabledTools: z.array(z.enum(["search_catalog", "quote_cart", "create_order", "get_order_status", "request_custom_order", "handoff_to_human"])),
  active: z.boolean(),
  createdAt: iso,
  updatedAt: iso,
});

export const channelSchema = z.object({
  id: uuid,
  storeId: uuid,
  name: z.string(),
  provider: z.literal("evolution"),
  integration: z.enum(["baileys", "cloud"]),
  instanceName: z.string(),
  status: z.enum(["created", "connecting", "connected", "disconnected"]),
  phoneNumber: nullableString,
  agentId: uuid.nullable(),
  createdAt: iso,
  updatedAt: iso,
});

export const conversationSchema = z.object({
  id: uuid,
  channelId: uuid,
  contactPhone: z.string(),
  contactName: nullableString,
  status: z.enum(["ai", "human", "closed"]),
  lastMessageAt: iso,
  createdAt: iso,
});

export const orderRequestSchema = z.object({
  id: uuid,
  storeId: uuid,
  conversationId: uuid.nullable(),
  contactPhone: z.string(),
  contactName: nullableString,
  items: z.array(z.object({ description: z.string(), quantity: z.number().int(), notes: z.string().optional() })),
  notes: nullableString,
  status: z.enum(["pending", "approved", "rejected"]),
  orderId: uuid.nullable(),
  resolvedAt: iso.nullable(),
  createdAt: iso,
});

// ---- store design

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const section = z.enum(["featured", "about", "benefits", "contact"]);

export const storeThemeSchema = z.object({
  version: z.literal(1),
  palette: z.object({ primary: hex, accent: hex.nullable(), background: hex, surface: hex, text: hex, muted: hex.nullable() }),
  fontPair: z.enum(["modern-sans", "classic-serif", "humanist", "rounded", "elegant", "tech"]),
  radius: z.enum(["none", "sm", "md", "lg", "full"]),
  density: z.enum(["compact", "comfortable", "spacious"]),
  layout: z.object({
    header: z.enum(["left", "centered", "minimal"]),
    hero: z.enum(["none", "banner", "split", "centered"]),
    grid: z.enum(["grid-2", "grid-3", "grid-4", "list"]),
    card: z.enum(["flat", "bordered", "shadow", "overlay"]),
    footer: z.enum(["simple", "columns"]),
  }),
  hero: z.object({ headline: z.string().max(80), subheadline: nullableString, ctaLabel: z.string().max(24) }),
  sections: z.array(section).max(4),
  about: nullableString,
  benefits: z.array(z.object({ title: z.string().min(1).max(30), text: z.string().max(80) })).max(4),
});

export const themeResponseSchema = z.object({ theme: storeThemeSchema.nullable() });
export const themeSaveSchema = z.object({ theme: storeThemeSchema.nullable() });
export const themePreviewSchema = z.object({ token: z.string().min(20), expiresAt: iso, theme: storeThemeSchema, slug: z.string() });

export const dashboardSummarySchema = z.object({
  orders: z.object({
    byStatus: z.object({
      pending_payment: z.number().int().min(0),
      paid: z.number().int().min(0),
      in_fulfillment: z.number().int().min(0),
      completed: z.number().int().min(0),
      cancelled: z.number().int().min(0),
    }),
    awaitingShipment: z.number().int().min(0),
    testOrders: z.number().int().min(0),
  }),
  revenue: z.object({ todayCents: cents, monthCents: cents, previousMonthCents: cents }),
  pendingOrderRequests: z.number().int().min(0),
  conversationsWithStaff: z.number().int().min(0),
});

const funnelCounts = {
  conversations: z.number().int().min(0),
  answered: z.number().int().min(0),
  handedOff: z.number().int().min(0),
  customRequests: z.number().int().min(0),
  quotesApproved: z.number().int().min(0),
  orders: z.number().int().min(0),
  paidOrders: z.number().int().min(0),
  revenueCents: cents,
  refundedCents: cents,
  aiReplies: z.number().int().min(0),
};

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const agentFunnelSchema = z.object({
  from: day,
  to: day,
  agents: z.array(z.object({ agentId: uuid.nullable(), name: z.string().min(1), ...funnelCounts })),
  total: z.object(funnelCounts),
});

export const carrierSchema = z.object({
  code: z.string().min(1),
  displayName: z.string().min(1),
  trackingUrlTemplate: z.string().nullable(),
  landingPageUrl: z.string().nullable(),
  codePattern: z.string().nullable(),
  codeExample: z.string().nullable(),
  capabilities: z.object({ fetchTrackingEvents: z.boolean(), webhook: z.boolean() }),
});

export const shipmentEventSchema = z.object({
  id: uuid,
  shipmentId: uuid,
  occurredAt: iso,
  status: shipmentStatus.nullable(),
  description: z.string(),
  location: nullableString,
  source: z.string(),
  externalId: nullableString,
  visibleToBuyer: z.boolean(),
  createdAt: iso,
});

export const refundSchema = z.object({
  id: uuid,
  orderId: uuid,
  amountCents: z.number().int().min(1),
  reason: z.enum(["customer_request", "duplicate", "fraud", "out_of_stock", "other"]),
  note: nullableString,
  status: z.enum(["pending", "succeeded", "failed"]),
  source: z.enum(["gateway", "manual", "external"]),
  chargeRef: nullableString,
  gatewayRef: nullableString,
  failureCode: nullableString,
  failureMessage: nullableString,
  requestedBy: nullableString,
  createdAt: iso,
  updatedAt: iso,
});

/** Raw `GET/PATCH /tenants/:id/ai-access` (the module normalizes it; this checks what the API actually sends). */
export const aiAccessResponseSchema = z.object({
  enabled: z.boolean(),
  updatedAt: iso.nullable(),
  mcp: z.object({ available: z.boolean(), url: z.url().nullable() }),
});

export const auditLogSchema = z.object({
  id: uuid,
  storeId: uuid.nullable(),
  occurredAt: iso,
  actorType: z.enum(["user", "platform_admin", "system", "webhook", "mcp"]),
  actorId: nullableString,
  actorLabel: nullableString,
  action: z.string().min(1),
  entityType: z.string().min(1),
  entityId: nullableString,
  summary: z.string(),
  changes: z.record(z.string(), z.unknown()).nullable(),
  requestId: nullableString,
  ip: nullableString,
  userAgent: nullableString,
});

export const adminRefundSchema = z.object({
  id: uuid,
  tenantId: uuid,
  orderId: uuid,
  amountCents: z.number().int().min(1),
  reason: z.enum(["customer_request", "duplicate", "fraud", "out_of_stock", "other"]),
  status: z.enum(["pending", "succeeded", "failed"]),
  source: z.enum(["gateway", "manual", "external"]),
  chargeRef: nullableString,
  gatewayRef: nullableString,
  failureCode: nullableString,
  createdAt: iso,
  updatedAt: iso,
  resolvable: z.boolean(),
});

export const adminResolvedRefundSchema = refundSchema.extend({ tenantId: uuid });

export const adminAuditLogSchema = auditLogSchema.extend({ tenantId: uuid.nullable() });

const tenantStatus = z.enum(["active", "suspended"]);

export const adminOverviewSchema = z.object({
  generatedAt: iso,
  tenants: z.object({
    total: z.number().int().min(0),
    byStatus: z.object({ active: z.number().int().min(0), suspended: z.number().int().min(0) }),
    byPlan: z.array(z.object({ planKey: z.string(), planName: z.string(), count: z.number().int().min(0) })),
  }),
  mrrCents: cents,
  gmv30dCents: z.number().int(),
  feesInvoiced30dCents: cents,
  orders: z.object({ last24h: z.number().int().min(0), last7d: z.number().int().min(0), testLast7d: z.number().int().min(0) }),
  aiJobs: z.object({ dead: z.number().int().min(0), failed: z.number().int().min(0) }),
  domains: z.object({ pending: z.number().int().min(0), failed: z.number().int().min(0) }),
  feePeriodsOverdue: z.number().int().min(0),
});

export const adminTenantRowSchema = z.object({
  id: uuid,
  name: z.string(),
  status: tenantStatus,
  planKey: z.string(),
  planName: z.string(),
  planSource: z.enum(["grant", "subscription", "default"]),
  grantExpiresAt: iso.nullable(),
  subscriptionStatus: z.string(),
  stores: z.number().int().min(0),
  members: z.number().int().min(0),
  createdAt: iso,
  lastActivityAt: iso.nullable(),
});

const tenantUsage = z.object({ used: z.number().int().min(0), limit: z.number().int().nullable() });

export const adminTenantDetailSchema = z.object({
  tenant: z.object({
    id: uuid,
    name: z.string(),
    status: tenantStatus,
    createdAt: iso,
    suspendedReason: nullableString,
    suspendedAt: iso.nullable(),
    suspendedBy: nullableString,
  }),
  members: z.array(z.object({ userId: uuid, role: z.enum(["owner", "admin", "operator", "support"]), email: nullableString, name: nullableString, joinedAt: iso })),
  stores: z.array(
    z.object({
      id: uuid,
      name: z.string(),
      slug: z.string(),
      status: z.enum(["active", "suspended"]),
      createdAt: iso,
      paymentsMode: z.enum(["test", "live", "none"]),
      testOrders: z.number().int().min(0),
      domains: z.array(z.object({ hostname: z.string(), status: z.enum(["pending", "active", "failed"]) })),
    }),
  ),
  subscription: z.object({ status: z.string(), planKey: nullableString, currentPeriodEnd: iso.nullable(), cancelAtPeriodEnd: z.boolean() }).nullable(),
  plan: z.object({ key: z.string(), name: z.string(), source: z.enum(["grant", "subscription", "default"]) }),
  planGrant: z
    .object({ id: uuid, planKey: z.string(), planName: z.string(), reason: z.string(), grantedBy: z.string(), startsAt: iso, expiresAt: iso.nullable(), createdAt: iso })
    .nullable(),
  usage: z.object({
    stores: tenantUsage,
    members: tenantUsage,
    channels: tenantUsage,
    agents: tenantUsage,
    aiReplies: tenantUsage,
  }),
  gmvByMonth: z.array(z.object({ month: z.string(), gmvCents: z.number().int(), orders: z.number().int().min(0) })),
  testOrders: z.number().int().min(0),
  lastActivityAt: iso.nullable(),
  aiJobs: z.record(z.string(), z.number().int().min(0)),
  recentAudit: z.array(adminAuditLogSchema),
});

export const adminPlanGrantSchema = z.object({
  id: uuid,
  planKey: z.string(),
  planName: z.string(),
  reason: z.string(),
  grantedBy: z.string(),
  startsAt: iso,
  expiresAt: iso.nullable(),
  revokedAt: iso.nullable(),
  revokedBy: nullableString,
  createdAt: iso,
  status: z.enum(["scheduled", "active", "expired", "revoked"]),
});

export const adminTenantPlanGrantsSchema = z.object({ active: adminPlanGrantSchema.nullable(), history: z.array(adminPlanGrantSchema) });

export const adminAiJobSchema = z.object({
  id: uuid,
  tenantId: uuid,
  conversationId: uuid,
  status: z.string(),
  attempts: z.number().int().min(0),
  maxAttempts: z.number().int().min(1),
  lastError: nullableString,
  updatedAt: iso,
});

export const adminDomainSchema = z.object({
  id: uuid,
  tenantId: uuid,
  storeId: uuid,
  hostname: z.string(),
  status: z.enum(["pending", "active", "failed"]),
  lastError: nullableString,
  updatedAt: iso,
});

export const adminPlanSchema = z.object({
  id: uuid,
  key: z.string(),
  name: z.string(),
  description: nullableString,
  feeBps: z.number().int().min(0).max(10_000),
  limits: planLimits,
  trialDays: z.number().int().min(0),
  isDefault: z.boolean(),
  status: z.enum(["active", "archived"]),
  sortOrder: z.number().int(),
  stripeProductId: nullableString,
  prices: z.array(z.object({ id: uuid, stripePriceId: z.string(), amountCents: cents, status: z.enum(["current", "retired"]), createdAt: iso, subscribers: z.number().int().min(0) })),
  subscribers: z.number().int().min(0).nullable(),
});
export const adminFeePeriodSchema = z.object({
  id: uuid,
  tenantId: uuid,
  kind: z.enum(["renewal", "final"]),
  periodStart: iso,
  periodEnd: iso,
  revenueCents: cents,
  feeCents: cents,
  status: z.enum(["invoiced", "paid", "waived"]),
  createdAt: iso,
});
