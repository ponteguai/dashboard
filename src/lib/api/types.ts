/** TypeScript mirrors of the platform API responses (dates arrive as ISO strings, money as integer centavos of BRL). */

export const ROLES = ["owner", "admin", "operator", "support"] as const;
export type Role = (typeof ROLES)[number];

export interface MeResponse {
  user: { id: string; email: string | null; emailVerified: boolean; name: string | null };
  tenants: UserTenant[];
}

export interface UserTenant {
  tenantId: string;
  tenantName: string;
  role: Role;
}

export interface Tenant {
  id: string;
  name: string;
  createdAt: string;
}

// ---- Orders

export type OrderStatus = "pending_payment" | "paid" | "in_fulfillment" | "completed" | "cancelled";
export type ShipmentStatus = "pending" | "posted" | "in_transit" | "delivered" | "failed" | "cancelled";

export interface OrderItem {
  id: string;
  productId: string | null;
  description: string;
  quantity: number;
  unitPriceCents: number;
}

export interface ShipmentItem {
  orderItemId: string;
  quantity: number;
}

export interface Shipment {
  id: string;
  carrier: string | null;
  /** Code from `GET /carriers`, when the operator picked one. */
  carrierCode: string | null;
  trackingCode: string | null;
  /** The carrier's tracking page for the code, when the carrier is known and has one. */
  trackingUrl: string | null;
  status: ShipmentStatus;
  /** Calendar date, `YYYY-MM-DD`. */
  estimatedDeliveryDate: string | null;
  contactName: string | null;
  contactPhone: string | null;
  notes: string | null;
  items: ShipmentItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ShippingAddress {
  recipientName: string;
  /** CEP, 8 digits. */
  postalCode: string;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  /** UF, 2 uppercase letters. */
  state: string;
}

/** `GET /v1/public/postal-codes/{postalCode}` (operationId `lookupPostalCode`). */
export interface PostalCodeAddress {
  /** `00000-000`. */
  postalCode: string;
  /** Null when the CEP covers a whole city. */
  street: string | null;
  neighborhood: string | null;
  city: string;
  /** UF, 2 uppercase letters. */
  state: string;
}

export interface Order {
  id: string;
  tenantId: string;
  storeId: string;
  customerId: string;
  status: OrderStatus;
  totalCents: number;
  notes: string | null;
  /** null = pickup or not informed yet. */
  shippingAddress: ShippingAddress | null;
  items: OrderItem[];
  shipments: Shipment[];
  paidAt: string | null;
  /** Money returned to the buyer so far (succeeded refunds); never above `totalCents`. */
  refundedCents: number;
  /** Placed while the store's Pagar.me key was a sandbox key (decided at creation). Never revenue, never in the platform fee. */
  isTest: boolean;
  createdAt: string;
  updatedAt: string;
}

/** `GET /orders/:id`: the snapshot plus who bought it and in which store (no extra lookups needed). */
export interface OrderDetail extends Order {
  customer: { id: string; name: string; phone: string | null; email: string | null; kind: "retail" | "wholesale" } | null;
  store: { id: string; name: string; slug: string } | null;
}

export interface OrderSummary {
  id: string;
  storeId: string;
  storeName: string;
  customerId: string;
  customerName: string;
  status: OrderStatus;
  totalCents: number;
  /** Refunded so far (centavos); the list carries it like the detail does. */
  refundedCents: number;
  /** Test order (see `Order.isTest`). */
  isTest: boolean;
  paidAt: string | null;
  createdAt: string;
}

export type NewOrderItem =
  | { productId: string; quantity: number }
  | { description: string; unitPriceCents: number; quantity: number };

export interface CreateOrderInput {
  storeId: string;
  customerId: string;
  items: NewOrderItem[];
  notes?: string;
  shippingAddress?: ShippingAddress;
}

export interface UpdateOrderInput {
  /** Missing = keep, null = clear. */
  shippingAddress?: ShippingAddress | null;
  notes?: string | null;
}

export interface ShipmentDetails {
  carrier?: string | null;
  /** A code from `GET /carriers`: the API fills the carrier name and checks the tracking code format. */
  carrierCode?: string | null;
  trackingCode?: string | null;
  estimatedDeliveryDate?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  notes?: string | null;
  /** Save a tracking code that does not match the carrier's usual format anyway. */
  force?: boolean;
}

export interface AddShipmentInput extends ShipmentDetails {
  items: ShipmentItem[];
}

export interface UpdateShipmentInput extends ShipmentDetails {
  status?: ShipmentStatus;
}

// ---- Carriers and shipment timeline

export interface Carrier {
  code: string;
  displayName: string;
  /** Deep link with `{code}`; null when there is none. */
  trackingUrlTemplate: string | null;
  landingPageUrl: string | null;
  /** Regular expression source of a valid (normalized) tracking code; null = no rule. */
  codePattern: string | null;
  codeExample: string | null;
  capabilities: { fetchTrackingEvents: boolean; webhook: boolean };
}

export interface ShipmentEvent {
  id: string;
  shipmentId: string;
  occurredAt: string;
  status: ShipmentStatus | null;
  description: string;
  location: string | null;
  /** `manual`, `carrier:<code>` (polled) or `webhook:<code>`. */
  source: string;
  externalId: string | null;
  visibleToBuyer: boolean;
  createdAt: string;
}

export interface AddShipmentEventInput {
  description: string;
  location?: string | null;
  occurredAt?: string;
  visibleToBuyer?: boolean;
}

// ---- Payments

export type PaymentStatus = "pending" | "paid" | "failed" | "canceled" | "refunded" | "partially_refunded";

// ---- Refunds

export const REFUND_REASONS = ["customer_request", "duplicate", "fraud", "out_of_stock", "other"] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];
export type RefundStatus = "pending" | "succeeded" | "failed";
export type RefundSource = "gateway" | "manual" | "external";

export interface Refund {
  id: string;
  orderId: string;
  amountCents: number;
  reason: RefundReason;
  note: string | null;
  status: RefundStatus;
  source: RefundSource;
  chargeRef: string | null;
  gatewayRef: string | null;
  failureCode: string | null;
  failureMessage: string | null;
  requestedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRefundInput {
  /** Omit to refund everything still refundable. */
  amountCents?: number;
  reason: RefundReason;
  note?: string | null;
  /** The money was (or will be) returned outside Pagar.me; only record it. */
  manual?: boolean;
}

export interface Payment {
  id: string;
  orderId: string;
  storeId: string;
  provider: "pagarme";
  providerLinkId: string | null;
  providerOrderId: string | null;
  checkoutUrl: string | null;
  status: PaymentStatus;
  amountCents: number;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PaymentMethod = "credit_card" | "pix" | "boleto";

/** `test` = a sandbox key (`sk_test_...`), `live` = any other key. Derived by the API when the key is saved; the key itself is never returned. */
export type CredentialMode = "test" | "live";

/** Mode of a store's gateway credentials; `none` = no credentials yet. */
export type PaymentsMode = CredentialMode | "none";

export interface CredentialStatus {
  configured: boolean;
  provider: "pagarme";
  /** null while not configured (and from an API that predates test mode: nothing is claimed then). */
  mode: CredentialMode | null;
  publicKey: string | null;
  webhookUsername: string | null;
  updatedAt: string | null;
}

export interface SaveCredentialsResult {
  storeId: string;
  provider: "pagarme";
  /** Mode detected from the saved key (null only from an API that predates test mode). */
  mode: CredentialMode | null;
  publicKey: string | null;
  webhookUsername: string;
  /** Returned only once, when the credentials are saved. */
  webhookPassword: string;
  webhookUrl: string | null;
  updatedAt: string;
}

// ---- Catalog / customers

export interface Product {
  id: string;
  tenantId: string;
  sku: string;
  name: string;
  description: string | null;
  /** As typed by the owner; matched case-insensitively by the API. */
  brand: string | null;
  /** Lowercase, unique, at most 20. */
  tags: string[];
  retailPriceCents: number;
  wholesalePriceCents: number | null;
  active: boolean;
  imageUrls: string[];
  createdAt: string;
}

export interface CatalogFacet {
  name: string;
  productCount: number;
}

/** `GET /products/facets`: brands and tags in use, most used first. */
export interface CatalogFacets {
  brands: CatalogFacet[];
  tags: CatalogFacet[];
}

export interface CreateProductInput {
  /** Omitted: the API generates one from the name. */
  sku?: string;
  name: string;
  description?: string;
  brand?: string;
  tags?: string[];
  retailPriceCents: number;
  wholesalePriceCents?: number | null;
  imageUrls?: string[];
}

export interface UpdateProductInput {
  sku?: string;
  name?: string;
  description?: string | null;
  /** `null` clears. */
  brand?: string | null;
  /** `null` clears. */
  tags?: string[] | null;
  retailPriceCents?: number;
  wholesalePriceCents?: number | null;
  imageUrls?: string[];
  active?: boolean;
}

export type CustomerKind = "retail" | "wholesale";

export interface Customer {
  id: string;
  tenantId: string;
  name: string;
  phone: string | null;
  email: string | null;
  kind: CustomerKind;
  /** Set once the personal data was erased (LGPD): the customer is then "Cliente removido" and read-only. */
  erasedAt: string | null;
  createdAt: string;
}

/** `GET /customers/:id/export` (LGPD): everything held about the customer. Served as a file, never rendered. */
export interface CustomerDataExport {
  generatedAt: string;
  customer: { id: string; name: string; phone: string | null; email: string | null; kind: string; createdAt: string };
  orders: Array<{
    id: string;
    storeId: string;
    status: string;
    isTest: boolean;
    totalCents: number;
    refundedCents: number;
    notes: string | null;
    shippingAddress: unknown;
    createdAt: string;
    paidAt: string | null;
    items: Array<{ description: string; quantity: number; unitPriceCents: number }>;
    shipments: Array<{
      carrier: string | null;
      trackingCode: string | null;
      status: string;
      estimatedDeliveryDate: string | null;
      contactName: string | null;
      contactPhone: string | null;
      notes: string | null;
      events: Array<{ occurredAt: string; status: string | null; description: string; location: string | null }>;
    }>;
    payments: Array<{ provider: string; status: string; amountCents: number; createdAt: string }>;
    refunds: Array<{ status: string; amountCents: number; reason: string; createdAt: string }>;
  }>;
  orderRequests: Array<{ createdAt: string; status: string; contactName: string | null; items: unknown; notes: string | null }>;
  conversations: Array<{
    startedAt: string;
    contactName: string | null;
    messages: Array<{ at: string; direction: "in" | "out"; sender: "contact" | "agent" | "staff"; text: string }>;
  }>;
}

/** `POST /customers/:id/erase`: what was erased (counts). Orders and payments stay, anonymized. */
export interface CustomerErasure {
  customerId: string;
  erasedAt: string;
  erased: { orders: number; shipments: number; orderRequests: number; conversations: number; messages: number };
}

export interface CreateCustomerInput {
  name: string;
  phone?: string;
  email?: string;
  kind?: CustomerKind;
}

export interface UpdateCustomerInput {
  name?: string;
  phone?: string | null;
  email?: string | null;
  kind?: CustomerKind;
}

// ---- Stores

export type StoreStatus = "active" | "suspended";

export interface Store {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  status: StoreStatus;
  description: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  externalFrontendUrl: string | null;
  allowedOrigins: string[];
  /** E-mail the buyer when a shipment changes status (posted, delivered, failed). Defaults to true. */
  notifyBuyersOnShipment: boolean;
  /** E-mail the buyer when a refund of their order succeeds. Defaults to true. */
  notifyBuyersOnRefund: boolean;
  /** WhatsApp the buyer when they place an order. Defaults to false. */
  notifyBuyersWhatsappOnOrder: boolean;
  /** WhatsApp the buyer when a shipment is posted, delivered or has a problem. Defaults to false. */
  notifyBuyersWhatsappOnShipment: boolean;
  /** WhatsApp the buyer when a refund of their order succeeds. Defaults to false. */
  notifyBuyersWhatsappOnRefund: boolean;
  /** WhatsApp reminders about an unpaid order (about 2 hours and 1 day after it was placed, while the payment link is valid). Defaults to false. */
  notifyBuyersWhatsappOnUnpaid: boolean;
  /** Staff number (not the channel's own) that gets a WhatsApp message when an agent hands a conversation to a person. Private; `null` = none. */
  handoffAlertPhone: string | null;
  /** E-mail the buyer a request to rate the order a day after delivery, and a reminder a few days later. Defaults to true. */
  notifyBuyersReviewEmail: boolean;
  /** WhatsApp the buyer the same request and reminder. Defaults to false. */
  notifyBuyersReviewWhatsapp: boolean;
  /** Banners of the home page in display order (at most 6), with their schedule. The public profile shows only the active ones inside it. */
  banners: StoreBanner[];
  /** `test`: the gateway key is a sandbox key, so new orders are test orders. `none`: no gateway credentials yet. */
  paymentsMode: PaymentsMode;
  createdAt: string;
}

export interface StoreBanner {
  id: string;
  /** Picture for wide screens (about 1920 px wide). */
  imageUrl: string;
  /** Picture for phones (about 4:5); `null` reuses `imageUrl`. */
  mobileImageUrl: string | null;
  alt: string;
  title: string | null;
  text: string | null;
  /** Button label; needs a `link`. */
  ctaLabel: string | null;
  /** An https address or an internal page of the store (`/perfumes`); `null`: not clickable. */
  link: string | null;
  tone: "dark" | "light";
  position: "left" | "right";
  /** The owner's switch: an inactive banner is kept but never shown. */
  active: boolean;
  /** ISO instants: shown from `startsAt` until `endsAt` (exclusive); either can be `null`. */
  startsAt: string | null;
  endsAt: string | null;
}

/** What the API takes for a banner: the same fields, with `id` omitted for a new one. */
export type StoreBannerInput = Omit<StoreBanner, "id"> & { id?: string | null };

export interface UpdateStoreInput {
  name?: string;
  slug?: string;
  status?: StoreStatus;
  description?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  externalFrontendUrl?: string | null;
  allowedOrigins?: string[];
  notifyBuyersOnShipment?: boolean;
  notifyBuyersOnRefund?: boolean;
  notifyBuyersWhatsappOnOrder?: boolean;
  notifyBuyersWhatsappOnShipment?: boolean;
  notifyBuyersWhatsappOnRefund?: boolean;
  notifyBuyersWhatsappOnUnpaid?: boolean;
  handoffAlertPhone?: string | null;
  notifyBuyersReviewEmail?: boolean;
  notifyBuyersReviewWhatsapp?: boolean;
  /** The complete list of banners (replaces the old one). */
  banners?: StoreBannerInput[];
}

// ---- Order reviews

/** What a buyer said about a delivered order (1 to 5 stars and an optional comment); one per order. */
export interface OrderReview {
  id: string;
  storeId: string;
  storeName: string;
  orderId: string;
  /** Short order reference shown to the buyer. */
  reference: string;
  /** Null when the buyer's personal data was erased. */
  buyerName: string | null;
  rating: number;
  /** Null when the buyer wrote nothing, or their data was erased. */
  comment: string | null;
  createdAt: string;
  /** When the buyer last changed it. */
  updatedAt: string;
}

export interface ReviewSummary {
  count: number;
  /** Mean rating with one decimal; null without reviews. */
  average: number | null;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
}

export interface AdminStoreProduct {
  productId: string;
  sku: string;
  name: string;
  productActive: boolean;
  visible: boolean;
  priceCents: number | null;
  effectivePriceCents: number;
  position: number;
}

export interface PublishProductInput {
  visible?: boolean;
  priceCents?: number | null;
  position?: number;
}

export type DomainStatus = "pending" | "active" | "failed";

/** A record the tenant creates at their DNS provider. `host` is the full record name. */
export interface DnsInstruction {
  type: "CNAME" | "A" | "TXT";
  host: string;
  value: string;
  purpose: string;
}

export interface StoreDomain {
  id: string;
  tenantId: string;
  storeId: string;
  hostname: string;
  status: DomainStatus;
  /** Why the domain is not active yet (sanitized English text from the API); null once active. */
  statusReason: string | null;
  provider: "vercel" | "development";
  providerId: string | null;
  /** Empty for `failed` domains, and right after the migration that moved domains to Vercel (until "Verificar"). */
  dnsInstructions: DnsInstruction[];
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---- Store design (theme)

export const FONT_PAIRS = ["modern-sans", "classic-serif", "humanist", "rounded", "elegant", "tech"] as const;
export const RADII = ["none", "sm", "md", "lg", "full"] as const;
export const DENSITIES = ["compact", "comfortable", "spacious"] as const;
export const HEADER_STYLES = ["left", "centered", "minimal"] as const;
export const HERO_STYLES = ["none", "banner", "split", "centered"] as const;
export const GRID_STYLES = ["grid-2", "grid-3", "grid-4", "list"] as const;
export const CARD_STYLES = ["flat", "bordered", "shadow", "overlay"] as const;
export const FOOTER_STYLES = ["simple", "columns"] as const;
export const SECTION_KEYS = ["featured", "about", "benefits", "contact"] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

/** The storefront design (`StoreTheme` of the API): structured tokens, never HTML/CSS. */
export interface StoreTheme {
  version: 1;
  palette: { primary: string; accent: string | null; background: string; surface: string; text: string; muted: string | null };
  fontPair: (typeof FONT_PAIRS)[number];
  radius: (typeof RADII)[number];
  density: (typeof DENSITIES)[number];
  layout: {
    header: (typeof HEADER_STYLES)[number];
    hero: (typeof HERO_STYLES)[number];
    grid: (typeof GRID_STYLES)[number];
    card: (typeof CARD_STYLES)[number];
    footer: (typeof FOOTER_STYLES)[number];
  };
  hero: { headline: string; subheadline: string | null; ctaLabel: string };
  sections: SectionKey[];
  about: string | null;
  benefits: { title: string; text: string }[];
}

export interface ThemeResponse {
  theme: StoreTheme | null;
}

export interface ThemePreview {
  /** Signed, valid for 30 minutes: open the storefront with `?preview=<token>`. */
  token: string;
  expiresAt: string;
  theme: StoreTheme;
  slug: string;
}

// ---- Dashboard

export interface DashboardSummary {
  orders: {
    /** Live orders only. */
    byStatus: Record<OrderStatus, number>;
    /** Live orders only. */
    awaitingShipment: number;
    /** Test orders of every status, counted apart: never part of the figures above or of the revenue. */
    testOrders: number;
  };
  revenue: { todayCents: number; monthCents: number; previousMonthCents: number };
  pendingOrderRequests: number;
  conversationsWithStaff: number;
}

// ---- Analytics

/** Funnel counters of the conversations started in the period (see the API's `AgentFunnel`). */
export interface AgentFunnelCounts {
  /** Conversations started in the period. */
  conversations: number;
  /** ...in which the agent sent at least one message. */
  answered: number;
  /** ...with a person now, or in which staff wrote at least once. Not a subset of `answered`. */
  handedOff: number;
  /** Custom order requests (any status) raised in those conversations. */
  customRequests: number;
  /** ...of which staff approved. */
  quotesApproved: number;
  /** Orders linked to those conversations: the agent's and approved quotes, never test or cancelled ones. */
  orders: number;
  paidOrders: number;
  /** Paid orders minus refunds. */
  revenueCents: number;
  refundedCents: number;
  /** Messages the agent sent in the period, whenever the conversation started. */
  aiReplies: number;
}

export interface AgentFunnelRow extends AgentFunnelCounts {
  /** `null`: conversations of channels without an agent. */
  agentId: string | null;
  name: string;
}

export interface AgentFunnel {
  /** `YYYY-MM-DD`, both ends included. */
  from: string;
  to: string;
  agents: AgentFunnelRow[];
  total: AgentFunnelCounts;
}

export interface AgentFunnelParams {
  from?: string;
  to?: string;
  storeId?: string;
}

// ---- Team

export interface Member {
  /** Membership id (what the `/team/members/:id` routes take). */
  id: string;
  tenantId: string;
  userId: string;
  role: Role;
  createdAt: string;
  email: string | null;
  name: string | null;
}

export type InviteRole = Exclude<Role, "owner">;

export interface Invitation {
  id: string;
  email: string;
  role: InviteRole;
  expiresAt: string;
  createdAt: string;
}

export interface CreatedInvitation extends Invitation {
  /** Returned once; only its hash is stored. */
  token: string;
}

// ---- Billing

export type SubscriptionStatus =
  | "none"
  | "incomplete"
  | "incomplete_expired"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "paused";

/** Every key is always present; `null` = unlimited. */
export interface PlanLimits {
  stores: number | null;
  members: number | null;
  /** WhatsApp numbers. */
  channels: number | null;
  /** AI agents. */
  agents: number | null;
  /** Messages the AI agents send per calendar month (Brazil, UTC-3). */
  aiRepliesPerMonth: number | null;
}

/** What is in use against the plan; `aiReplies` is counted in the current month. */
export interface PlanUsage {
  stores: number;
  /** Includes pending invitations (they hold a seat). */
  members: number;
  channels: number;
  agents: number;
  aiReplies: number;
}

export interface PlanView {
  key: string;
  name: string;
  monthlyPriceCents: number;
  /** Basis points: 100 = 1%. */
  feeBps: number;
  limits: PlanLimits;
  purchasable: boolean;
}

export interface BillingOverview {
  enabled: boolean;
  plans: PlanView[];
  /** The plan in force: an active plan grant first, then the subscription, then the default plan. */
  currentPlan: PlanView;
  /** Where `currentPlan` comes from (absent on API versions before plan grants). */
  planSource?: PlanSource;
  /** The active plan grant (given by the platform, no payment), when it decides `currentPlan`. */
  grant?: { planKey: string; startsAt: string; expiresAt: string | null } | null;
  subscription: {
    status: SubscriptionStatus;
    planKey: string | null;
    startedAt: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  } | null;
  usage: PlanUsage;
  /** The calendar month in Brazil that the monthly counter (`aiReplies`) belongs to. */
  monthlyPeriod: { start: string; end: string };
  upcomingFee: {
    periodStart: string;
    revenueCents: number;
    feeBps: number;
    estimatedFeeCents: number;
    renewsAt: string | null;
  } | null;
}

export interface FeePeriod {
  id: string;
  stripeInvoiceId: string;
  kind: "renewal" | "final";
  periodStart: string;
  periodEnd: string;
  revenueCents: number;
  feeBps: number;
  feeCents: number;
  currency: string | null;
  status: "invoiced" | "paid" | "waived";
  createdAt: string;
  updatedAt: string;
}

// ---- WhatsApp agents

export const AGENT_TOOLS = ["search_catalog", "quote_cart", "create_order", "get_order_status", "request_custom_order", "handoff_to_human"] as const;
export type AgentTool = (typeof AGENT_TOOLS)[number];

export interface Agent {
  id: string;
  name: string;
  systemPrompt: string;
  model: string | null;
  temperature: number;
  enabledTools: AgentTool[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AgentInput {
  name?: string;
  systemPrompt?: string;
  enabledTools?: AgentTool[];
  active?: boolean;
}

export type ChannelStatus = "created" | "connecting" | "connected" | "disconnected";
export type ChannelIntegration = "baileys" | "cloud";

export interface Channel {
  id: string;
  storeId: string;
  name: string;
  provider: "evolution";
  integration: ChannelIntegration;
  instanceName: string;
  status: ChannelStatus;
  phoneNumber: string | null;
  agentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateChannelInput {
  storeId: string;
  name: string;
  integration: ChannelIntegration;
  agentId?: string | null;
  cloud?: { accessToken: string; phoneNumberId: string; businessId?: string };
}

/** What creating or (re)connecting a channel returns to pair a phone. */
export interface ChannelPairing {
  qrBase64: string | null;
  pairingCode: string | null;
}

export type ConversationStatus = "ai" | "human" | "closed";
export type MessageSender = "contact" | "agent" | "staff";

export interface Conversation {
  id: string;
  channelId: string;
  contactPhone: string;
  contactName: string | null;
  status: ConversationStatus;
  lastMessageAt: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  direction: "in" | "out";
  sender: MessageSender;
  body: string;
  createdAt: string;
}

export type OrderRequestStatus = "pending" | "approved" | "rejected";

/** What happened to the WhatsApp message that carries the quote to the customer when a request is approved. */
export type QuoteNotice = "sent" | "no_channel" | "failed" | "skipped";

/** `POST /order-requests/:id/approve`: the new order plus the outcome of the quote sent to the customer. */
export type ApprovedOrder = Order & { customerNotification: QuoteNotice };

export interface OrderRequestItem {
  description: string;
  quantity: number;
  notes?: string;
}

export interface OrderRequest {
  id: string;
  storeId: string;
  conversationId: string | null;
  contactPhone: string;
  contactName: string | null;
  items: OrderRequestItem[];
  notes: string | null;
  status: OrderRequestStatus;
  orderId: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

// ---- Audit log

/** `mcp`: an AI client acting for a signed-in user (`actorLabel` reads `<masked e-mail> via <client>`). */
export type AuditActorType = "user" | "platform_admin" | "system" | "webhook" | "mcp";

export interface AuditLog {
  id: string;
  storeId: string | null;
  occurredAt: string;
  actorType: AuditActorType;
  /** User id, Clerk id of the admin, or the provider/source name. */
  actorId: string | null;
  /** Name (or masked e-mail) of the actor when it happened. */
  actorLabel: string | null;
  /** Dotted name such as `order.refund.requested`. */
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  /**
   * Field-level changes: `{ field: { before?, after?, truncated? } }` (updates both sides, creates `after`, deletes
   * `before`) plus `redactedFields` (names only). See `changeSummary`.
   */
  changes: Record<string, unknown> | null;
  requestId: string | null;
  ip: string | null;
  userAgent: string | null;
}

export interface AdminAuditLog extends AuditLog {
  tenantId: string | null;
}

export interface AuditLogFilters {
  actor?: string;
  actorType?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  storeId?: string;
  from?: string;
  to?: string;
}

// ---- Platform admin (back-office)

export type TenantStatus = "active" | "suspended";

export interface AdminOverview {
  generatedAt: string;
  tenants: { total: number; byStatus: { active: number; suspended: number }; byPlan: Array<{ planKey: string; planName: string; count: number }> };
  /** Sum of the monthly price of every `active` subscription (an estimate). */
  mrrCents: number;
  /** Paid orders of the last 30 days across tenants, net of refunds. */
  gmv30dCents: number;
  feesInvoiced30dCents: number;
  /** `last24h`/`last7d` are live orders only; `testLast7d` counts the test orders of the last 7 days apart. */
  orders: { last24h: number; last7d: number; testLast7d: number };
  aiJobs: { dead: number; failed: number };
  domains: { pending: number; failed: number };
  /** Fee periods still `invoiced` more than 14 days after they ended. */
  feePeriodsOverdue: number;
}

/** Where a tenant's plan comes from: a platform grant (no payment), a Stripe subscription or the default plan. */
export type PlanSource = "grant" | "subscription" | "default";

export interface AdminTenantRow {
  id: string;
  name: string;
  status: TenantStatus;
  /** The effective plan (grant, else subscription, else default). */
  planKey: string;
  planName: string;
  /** Absent on API versions before plan grants. */
  planSource?: PlanSource;
  /** Expiry of the active plan grant; null without a grant or when it never expires. */
  grantExpiresAt?: string | null;
  subscriptionStatus: string;
  stores: number;
  members: number;
  createdAt: string;
  lastActivityAt: string | null;
}

export interface AdminTenantDetail {
  tenant: { id: string; name: string; status: TenantStatus; createdAt: string; suspendedReason: string | null; suspendedAt: string | null; suspendedBy: string | null };
  members: Array<{ userId: string; role: Role; email: string | null; name: string | null; joinedAt: string }>;
  stores: Array<{
    id: string;
    name: string;
    slug: string;
    status: StoreStatus;
    createdAt: string;
    paymentsMode: PaymentsMode;
    /** Test orders of this store (never part of the GMV). */
    testOrders: number;
    domains: Array<{ hostname: string; status: DomainStatus }>;
  }>;
  subscription: { status: string; planKey: string | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean } | null;
  plan: { key: string; name: string; source: PlanSource };
  /** The active plan grant, when there is one. */
  planGrant: { id: string; planKey: string; planName: string; reason: string; grantedBy: string; startsAt: string; expiresAt: string | null; createdAt: string } | null;
  usage: { [K in keyof PlanUsage]: { used: number; limit: number | null } };
  /** Live orders only. */
  gmvByMonth: Array<{ month: string; gmvCents: number; orders: number }>;
  /** Test orders of all the tenant's stores. */
  testOrders: number;
  lastActivityAt: string | null;
  /** AI jobs of the tenant by status. */
  aiJobs: Record<string, number>;
  recentAudit: AdminAuditLog[];
}

export type TenantDeletionStep = "billing" | "secrets" | "whatsapp" | "domains" | "storage" | "data";

/** Progress (or, once `completed`, the platform's record) of the irreversible deletion of a company. */
export interface AdminTenantDeletion {
  tenantId: string;
  tenantName: string;
  /** Clerk user id of the platform admin who asked. */
  requestedBy: string;
  status: "running" | "failed" | "completed";
  steps: Array<{ key: TenantDeletionStep; done: boolean }>;
  completedSteps: TenantDeletionStep[];
  /** Counts per step and the subscription outcome; never personal data. */
  report: Record<string, number | string>;
  lastError: string | null;
  attempts: number;
  requestedAt: string;
  updatedAt: string;
  completedAt: string | null;
  /** `failed`, or interrupted (`running` without progress for 15 min): asking again resumes it. */
  resumable: boolean;
}

export interface AdminAiJob {
  id: string;
  tenantId: string;
  conversationId: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  updatedAt: string;
}

export interface AdminDomain {
  id: string;
  tenantId: string;
  storeId: string;
  hostname: string;
  status: DomainStatus;
  lastError: string | null;
  updatedAt: string;
}

/** Most severe first (`GET /v1/admin/channels`). */
export type ChannelAttentionReason = "disconnected" | "no_agent" | "agent_inactive" | "agent_not_answering";

/** A WhatsApp channel of any company (`GET /v1/admin/channels`). Never carries credentials or contact numbers. */
export interface AdminChannel {
  id: string;
  tenant: { id: string; name: string };
  store: { id: string; name: string; slug: string };
  name: string;
  integration: ChannelIntegration;
  /** As last stored from the provider's events. */
  status: ChannelStatus;
  /** The channel's own number, when known. */
  phoneNumber: string | null;
  createdAt: string;
  agent: { id: string; name: string; active: boolean } | null;
  lastInboundAt: string | null;
  /** Agent or staff. */
  lastOutboundAt: string | null;
  /** Conversations waiting for a person. */
  humanConversations: number;
  unansweredConversations: number;
  attention: boolean;
  attentionReasons: ChannelAttentionReason[];
}

export interface AdminAiUsageRow {
  tenant: { id: string; name: string; status: "active" | "suspended" };
  /** The company's plan today (also for past months). */
  plan: { key: string; name: string };
  aiReplies: { used: number; limit: number | null; percentUsed: number | null };
  aiJobs: { dead: number; failed: number };
  /** An estimate from assumed unit costs, not a provider bill. */
  estimatedCostCents: number;
}

/** `GET /v1/admin/ai-usage`: totals cover every company; `items` is one page (`X-Total-Count` = companies). */
export interface AdminAiUsage {
  month: string;
  periodStart: string;
  periodEnd: string;
  unitCostCents: { aiReply: number };
  totals: { tenants: number; aiReplies: number; aiJobsDead: number; aiJobsFailed: number; estimatedCostCents: number };
  items: AdminAiUsageRow[];
}

export interface AdminFeePeriod {
  id: string;
  tenantId: string;
  kind: "renewal" | "final";
  periodStart: string;
  periodEnd: string;
  revenueCents: number;
  feeCents: number;
  status: "invoiced" | "paid" | "waived";
  createdAt: string;
}

/** A refund in the cross-tenant queue (`GET /v1/admin/refunds`). */
export interface AdminRefund {
  id: string;
  tenantId: string;
  orderId: string;
  amountCents: number;
  reason: RefundReason;
  status: RefundStatus;
  source: RefundSource;
  chargeRef: string | null;
  gatewayRef: string | null;
  failureCode: string | null;
  createdAt: string;
  updatedAt: string;
  /** `pending` and requested more than 15 minutes ago: the resolve endpoint accepts it. */
  resolvable: boolean;
}

export type RefundResolution = "succeeded" | "failed";

export interface ResolveRefundInput {
  outcome: RefundResolution;
  /** 3-300 characters; for `failed` it becomes the refund's failure message. */
  note: string;
}

/** The refund after `POST /v1/admin/refunds/:id/resolve`. */
export type AdminResolvedRefund = Refund & { tenantId: string };

export type AdminSearchKind = "tenant" | "store" | "domain" | "member" | "order";
export type AdminSearchField =
  | "tenant_id"
  | "tenant_name"
  | "store_id"
  | "store_slug"
  | "store_former_slug"
  | "store_name"
  | "domain_hostname"
  | "allowed_origin"
  | "member_email"
  | "member_name"
  | "order_id";

/** One hit of `GET /v1/admin/search` (exact matches first, at most 20 per kind). */
export interface AdminSearchResult {
  kind: AdminSearchKind;
  /** Tenant/store name, hostname or origin, `Nome <e-mail>` of a member, order id. */
  label: string;
  /** The member's role, the domain's or the order's status. */
  detail: string | null;
  tenant: { id: string; name: string; status: "active" | "suspended" };
  store: { id: string; name: string; slug: string } | null;
  matched: { field: AdminSearchField; value: string; exact: boolean };
}

export interface AdminSearchResponse {
  query: string;
  results: AdminSearchResult[];
}

/** A Stripe price of a plan. Prices are immutable: a change creates a new one and retires the old one. */
export interface AdminPlanPrice {
  id: string;
  stripePriceId: string;
  amountCents: number;
  status: "current" | "retired";
  createdAt: string;
  /** Entitled subscriptions (trialing, active, past_due) still on this price. */
  subscribers: number;
}

/** A subscription plan as the platform admin sees it (`GET /v1/admin/billing/plans[/:id]`). */
export interface AdminPlan {
  id: string;
  /** Immutable slug; also what subscriptions store as `planKey`. */
  key: string;
  name: string;
  description: string | null;
  /** Basis points: 100 = 1%. */
  feeBps: number;
  limits: PlanLimits;
  trialDays: number;
  /** The plan of tenants without a paid subscription: never has a price, a trial, nor is archived. */
  isDefault: boolean;
  status: "active" | "archived";
  sortOrder: number;
  stripeProductId: string | null;
  /** Current price first, then the retired ones. */
  prices: AdminPlanPrice[];
  /** Entitled subscriptions on the plan; null for the default plan. */
  subscribers: number | null;
}

/** `POST /v1/admin/billing/plans` (exactly one of `monthlyPriceCents` / `stripePriceId`). */
export interface CreatePlanInput {
  key: string;
  name: string;
  description?: string;
  feeBps: number;
  limits: PlanLimits;
  trialDays?: number;
  sortOrder?: number;
  monthlyPriceCents?: number;
  stripePriceId?: string;
}

/** `PATCH /v1/admin/billing/plans/:id` (`limits` replaces all five; the key never changes). */
export interface UpdatePlanInput {
  name?: string;
  description?: string | null;
  feeBps?: number;
  limits?: PlanLimits;
  trialDays?: number;
  sortOrder?: number;
}

/** `POST /v1/admin/billing/plans/:id/price`. */
export interface AdminPlanPriceChange {
  plan: AdminPlan;
  /** Subscribers still paying a retired (grandfathered) price. */
  subscribersOnRetiredPrices: number;
  /** `manual`: the new price must be added to the Stripe customer portal by hand. */
  portalSync: "done" | "manual";
}

export type PlanGrantStatus = "scheduled" | "active" | "expired" | "revoked";

/** A plan the platform gave a tenant without Stripe (`/v1/admin/tenants/:id/plan-grant`). */
export interface AdminPlanGrant {
  id: string;
  planKey: string;
  /** The plan's current name. */
  planName: string;
  reason: string;
  /** Clerk user id of the admin who granted it. */
  grantedBy: string;
  startsAt: string;
  /** null = until revoked. */
  expiresAt: string | null;
  /** Also set when a newer grant replaced this one. */
  revokedAt: string | null;
  revokedBy: string | null;
  createdAt: string;
  status: PlanGrantStatus;
}

export interface AdminTenantPlanGrants {
  active: AdminPlanGrant | null;
  /** Newest first (at most 50), the active one included. */
  history: AdminPlanGrant[];
}

/** `POST /v1/admin/tenants/:id/plan-grant`: `expiresAt` is an ISO date-time with a time zone (omit for no expiry). */
export interface GrantPlanInput {
  planKey: string;
  reason: string;
  expiresAt?: string;
}

// ---- Announcements (platform admin: service notices e-mailed to the companies' owners)

export type AnnouncementAudience = "all_active" | "plan" | "tenants";
export type AnnouncementRecipientRoles = "owners" | "owners_admins";
export type AnnouncementStatus = "draft" | "sending" | "sent" | "failed";

/** `GET /v1/admin/announcements[/:id]`. */
export interface AdminAnnouncement {
  id: string;
  subject: string;
  /** Plain text with markdown-lite rules (paragraphs, `- ` bullets, `# ` heading, `**bold**`, links); the API escapes it. */
  body: string;
  audience: AnnouncementAudience;
  planKeys: string[];
  tenantIds: string[];
  recipientRoles: AnnouncementRecipientRoles;
  /** Only for `plan` / `tenants`: suspended companies are excluded unless true. */
  includeSuspended: boolean;
  status: AnnouncementStatus;
  /** Clerk user id of the admin who wrote it. */
  createdBy: string;
  sendRequestedAt: string | null;
  /** When the last delivery finished. */
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
  counts: { recipients: number; sent: number; failed: number; pending: number };
}

export interface AdminAnnouncementFailure {
  tenantId: string;
  tenantName: string | null;
  email: string;
  /** `pending`: failed an attempt and will be tried again. */
  status: "pending" | "failed";
  attempts: number;
  error: string | null;
  updatedAt: string;
}

export interface AdminAnnouncementDetail extends AdminAnnouncement {
  /** Drafts only: who would receive it right now (`emails` is what `send` must confirm). */
  audienceSize: { companies: number; emails: number } | null;
  /** Up to 100, most recent first. */
  failures: AdminAnnouncementFailure[];
}

/** `POST /v1/admin/announcements`. */
export interface CreateAnnouncementInput {
  subject: string;
  body: string;
  audience: AnnouncementAudience;
  planKeys?: string[];
  tenantIds?: string[];
  recipientRoles?: AnnouncementRecipientRoles;
  includeSuspended?: boolean;
}

/** `PATCH /v1/admin/announcements/:id` (drafts only). */
export type UpdateAnnouncementInput = Partial<CreateAnnouncementInput>;

/** `POST /v1/admin/announcements/:id/preview`: the e-mail exactly as sent. */
export interface AdminAnnouncementPreview {
  subject: string;
  html: string;
  text: string;
}

// ---- Platform health (`GET /v1/admin/health`)

export type PlatformHealthStatus = "ok" | "degraded" | "down";
export type IntegrationState = "ok" | "failing" | "down" | "disabled" | "unknown";
export type IntegrationName = "database" | "redis" | "llm" | "design_llm" | "evolution" | "email" | "stripe" | "storage" | "vercel_domains" | "clerk" | "sentry" | "mcp_server";
export type HealthReasonCode = "database_unreachable" | "migrations_pending" | "signals_unavailable" | "redis_unreachable" | "integration_failing" | "mcp_unreachable" | "ai_jobs_dead" | "ai_queue_backlog";

/** One integration: configuration facts (never secrets) and what the API process that answered saw since it started. */
export interface AdminIntegrationHealth {
  name: IntegrationName;
  configured: boolean;
  state: IntegrationState;
  /** The state comes from real calls (or a live check), not only from the configuration. */
  observed: boolean;
  details: Record<string, string | number | boolean | null>;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  /** Scrubbed provider message (usually English). */
  lastError: string | null;
  consecutiveFailures: number;
}

export interface AdminHealth {
  generatedAt: string;
  status: PlatformHealthStatus;
  reasons: Array<{ code: HealthReasonCode; severity: "degraded" | "down"; integration: IntegrationName | null; message: string }>;
  api: { version: string; nodeVersion: string; environment: string; startedAt: string; uptimeSeconds: number };
  /** Null when the database could not be read. */
  migrations: { applied: number; available: number; pending: string[] } | null;
  mcpServer: { configured: boolean; reachable: boolean | null; version: string | null };
  integrations: AdminIntegrationHealth[];
  aiJobs: { dead24h: number; failed24h: number; retrying: number; overdue: number; oldestOverdueSeconds: number | null; latestError: { message: string; at: string } | null } | null;
  domains: { failed: number } | null;
  feePeriodsOverdue: number | null;
}

/** `POST /v1/admin/health/check/:integration` (only `llm` and `evolution` have a live check). */
export interface AdminIntegrationCheck {
  integration: "llm" | "evolution";
  ok: boolean;
  detail: string;
  latencyMs: number;
  checkedAt: string;
}

// ---- AI access (authenticated MCP server)

/** `GET/PATCH /v1/tenants/:id/ai-access` (owner only). `mcp.url` is null while the platform has the MCP server off. */
export interface AiAccess {
  enabled: boolean;
  updatedAt: string | null;
  mcp: { available: boolean; url: string | null };
}
