import { can, type Permission } from "@/lib/auth/permissions";
import type { Role } from "@/lib/api/types";

export type NavIcon =
  | "home"
  | "orders"
  | "products"
  | "customers"
  | "reviews"
  | "stores"
  | "analytics"  | "team"
  | "billing"
  | "channels"
  | "agents"
  | "conversations"
  | "requests"
  | "activity"
  | "ai"
  | "connect";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  /** Hidden for roles without this permission. */
  permission?: Permission;
  /** Hidden until the flag is on (known only to the layout, e.g. the company has AI access switched on). */
  requiresFlag?: NavFlag;
  /** Key of the sidebar counter shown next to the label (from `/v1/dashboard/summary`). */
  badge?: NavBadgeKey;
}

export type NavFlag = "aiConnect";
export type NavFlags = Partial<Record<NavFlag, boolean>>;

export type NavBadgeKey = "pendingOrderRequests" | "conversationsWithStaff";
export type NavBadges = Partial<Record<NavBadgeKey, number>>;

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    items: [
      { href: "/", label: "Início", icon: "home" },
      { href: "/orders", label: "Pedidos", icon: "orders" },
      { href: "/products", label: "Produtos", icon: "products" },
      { href: "/customers", label: "Clientes", icon: "customers" },
      { href: "/reviews", label: "Avaliações", icon: "reviews" },
      { href: "/stores", label: "Lojas", icon: "stores" },
      { href: "/analytics", label: "Análises", icon: "analytics", permission: "read" },
    ],
  },
  {
    label: "WhatsApp",
    items: [
      { href: "/channels", label: "Canais", icon: "channels", permission: "channels:manage" },
      { href: "/agents", label: "Agentes", icon: "agents", permission: "channels:manage" },
      { href: "/conversations", label: "Conversas", icon: "conversations", badge: "conversationsWithStaff" },
      { href: "/order-requests", label: "Pedidos sob consulta", icon: "requests", badge: "pendingOrderRequests" },
    ],
  },
  {
    label: "Conta",
    items: [
      { href: "/team", label: "Equipe", icon: "team" },
      { href: "/activity", label: "Atividade", icon: "activity", permission: "audit:read" },
      { href: "/settings/billing", label: "Assinatura", icon: "billing", permission: "billing:manage" },
      { href: "/settings/ai-access", label: "Acesso por IA", icon: "ai", permission: "ai_access:manage" },
      { href: "/settings/connect-ai", label: "Conectar IA", icon: "connect", permission: "ai_access:manage", requiresFlag: "aiConnect" },
    ],
  },
];

/** The navigation a role can use (groups left empty are dropped). `flags` turns on the entries that depend on company state. */
export function visibleNav(role: Role, flags: NavFlags = {}): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => (!item.permission || can(role, item.permission)) && (!item.requiresFlag || flags[item.requiresFlag] === true)),
  })).filter((group) => group.items.length > 0);
}

/** Counter text for a sidebar badge: nothing for 0/missing, `99+` for large numbers. */
export function badgeLabel(count: number | undefined): string | null {
  if (!count || count < 1) return null;
  return count > 99 ? "99+" : String(count);
}

/** Whether `pathname` belongs to the nav item (exact for `/`, prefix match otherwise). */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
