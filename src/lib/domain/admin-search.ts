import type { AdminSearchField, AdminSearchKind, AdminSearchResult } from "@/lib/api/types";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { statusMeta } from "./status";

export const ADMIN_SEARCH_MIN = 2;
export const ADMIN_SEARCH_MAX = 100;

export type AdminSearchInput = { state: "empty"; q: "" } | { state: "too_short"; q: string } | { state: "ok"; q: string };

/** The `q` of `/admin/search`: trimmed, inner spaces collapsed, cut at 100; the API needs at least 2 characters. */
export function parseAdminSearch(value: string | string[] | undefined): AdminSearchInput {
  const q = (Array.isArray(value) ? value[0] : value)?.trim().replace(/\s+/g, " ").slice(0, ADMIN_SEARCH_MAX) ?? "";
  if (!q) return { state: "empty", q: "" };
  return q.length < ADMIN_SEARCH_MIN ? { state: "too_short", q } : { state: "ok", q };
}

export const ADMIN_SEARCH_KIND_LABELS: Record<AdminSearchKind, string> = {
  tenant: "Empresas",
  store: "Lojas",
  domain: "Domínios e origens",
  member: "Membros",
  order: "Pedidos",
};

const KIND_ORDER: readonly AdminSearchKind[] = ["tenant", "store", "domain", "member", "order"];

export const ADMIN_SEARCH_FIELD_LABELS: Record<AdminSearchField, string> = {
  tenant_id: "ID da empresa",
  tenant_name: "Nome da empresa",
  store_id: "ID da loja",
  store_slug: "Slug da loja",
  store_former_slug: "Slug antigo da loja",
  store_name: "Nome da loja",
  domain_hostname: "Domínio próprio",
  allowed_origin: "Origem permitida",
  member_email: "E-mail do membro",
  member_name: "Nome do membro",
  order_id: "ID do pedido",
};

export const searchFieldLabel = (field: string): string => ADMIN_SEARCH_FIELD_LABELS[field as AdminSearchField] ?? field;

/** The role of a member, the status of a domain or an order, in Portuguese; null when there is nothing to add. */
export function searchDetailLabel(result: Pick<AdminSearchResult, "kind" | "detail">): string | null {
  if (!result.detail) return null;
  if (result.kind === "member") return ROLE_LABELS[result.detail as keyof typeof ROLE_LABELS] ?? result.detail;
  if (result.kind === "domain") return statusMeta("domain", result.detail).label;
  if (result.kind === "order") return statusMeta("order", result.detail).label;
  return result.detail;
}

export interface AdminSearchGroup {
  kind: AdminSearchKind;
  label: string;
  results: AdminSearchResult[];
}

/** Results grouped by kind in a fixed order (empty groups left out); the API's order (exact first) is kept inside each group. */
export function groupAdminSearch(results: readonly AdminSearchResult[]): AdminSearchGroup[] {
  return KIND_ORDER.map((kind) => ({ kind, label: ADMIN_SEARCH_KIND_LABELS[kind], results: results.filter((result) => result.kind === kind) })).filter((group) => group.results.length > 0);
}
