import type {
  CustomerKind,
  DomainStatus,
  OrderStatus,
  PaymentStatus,
  ShipmentStatus,
  StoreStatus,
} from "@/lib/api/types";
import { CHANNEL_STATUS, CONVERSATION_STATUS, ORDER_REQUEST_STATUS } from "./assistant";
import { FEE_STATUS, SUBSCRIPTION_STATUS } from "./billing";
import { REFUND_STATUS } from "./refunds";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

export interface StatusMeta {
  label: string;
  tone: Tone;
}

export const ORDER_STATUS: Record<OrderStatus, StatusMeta> = {
  pending_payment: { label: "Aguardando pagamento", tone: "warning" },
  paid: { label: "Pago", tone: "info" },
  in_fulfillment: { label: "Em envio", tone: "info" },
  completed: { label: "Concluído", tone: "success" },
  cancelled: { label: "Cancelado", tone: "neutral" },
};

export const SHIPMENT_STATUS: Record<ShipmentStatus, StatusMeta> = {
  pending: { label: "Pendente", tone: "warning" },
  posted: { label: "Postado", tone: "info" },
  in_transit: { label: "Em trânsito", tone: "info" },
  delivered: { label: "Entregue", tone: "success" },
  failed: { label: "Falhou", tone: "danger" },
  cancelled: { label: "Cancelado", tone: "neutral" },
};

export const PAYMENT_STATUS: Record<PaymentStatus, StatusMeta> = {
  pending: { label: "Pendente", tone: "warning" },
  paid: { label: "Pago", tone: "success" },
  failed: { label: "Falhou", tone: "danger" },
  canceled: { label: "Cancelado", tone: "neutral" },
  partially_refunded: { label: "Reembolsado em parte", tone: "warning" },
  refunded: { label: "Reembolsado", tone: "danger" },
};

export const STORE_STATUS: Record<StoreStatus, StatusMeta> = {
  active: { label: "Ativa", tone: "success" },
  suspended: { label: "Suspensa", tone: "warning" },
};

export const DOMAIN_STATUS: Record<DomainStatus, StatusMeta> = {
  pending: { label: "Pendente", tone: "warning" },
  active: { label: "Ativo", tone: "success" },
  failed: { label: "Falhou", tone: "danger" },
};

export const CUSTOMER_KIND: Record<CustomerKind, string> = {
  retail: "Varejo",
  wholesale: "Atacado",
};

export const ORDER_STATUSES = Object.keys(ORDER_STATUS) as OrderStatus[];
export const SHIPMENT_STATUSES = Object.keys(SHIPMENT_STATUS) as ShipmentStatus[];

export type StatusKind = "order" | "shipment" | "payment" | "store" | "domain" | "channel" | "conversation" | "orderRequest" | "subscription" | "fee" | "refund";

const MAPS: Record<StatusKind, Record<string, StatusMeta>> = {
  order: ORDER_STATUS,
  shipment: SHIPMENT_STATUS,
  payment: PAYMENT_STATUS,
  store: STORE_STATUS,
  domain: DOMAIN_STATUS,
  channel: CHANNEL_STATUS,
  conversation: CONVERSATION_STATUS,
  orderRequest: ORDER_REQUEST_STATUS,
  subscription: SUBSCRIPTION_STATUS,
  fee: FEE_STATUS,
  refund: REFUND_STATUS,
};

/** Label and tone for any status; unknown values (a newer API) fall back to the raw value. */
export function statusMeta(kind: StatusKind, status: string): StatusMeta {
  return MAPS[kind][status] ?? { label: status, tone: "neutral" };
}
