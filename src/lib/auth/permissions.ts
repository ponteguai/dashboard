import type { Role } from "@/lib/api/types";

export const PERMISSIONS = [
  "read",
  "catalog:write",
  "customers:write",
  "orders:write",
  "shipments:write",
  "conversations:write",
  "stores:manage",
  "payments:manage",
  "billing:manage",
  "team:manage",
  "channels:manage",
  "orders:refund",
  "audit:read",
  "ai_access:manage",
  "privacy:manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const OPERATOR: readonly Permission[] = ["read", "catalog:write", "customers:write", "orders:write", "shipments:write", "conversations:write"];
const SUPPORT: readonly Permission[] = ["read", "shipments:write", "conversations:write"];

/** Mirror of the API's role table. Only used to hide or disable controls: the API is the one that enforces. */
const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  owner: new Set(PERMISSIONS),
  // `ai_access:manage` (the AI-access switch) is the only thing an admin cannot do: owner only
  admin: new Set(PERMISSIONS.filter((permission) => permission !== "ai_access:manage")),
  operator: new Set(OPERATOR),
  support: new Set(SUPPORT),
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function permissionsOf(role: Role): Permission[] {
  return PERMISSIONS.filter((permission) => can(role, permission));
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  operator: "Operador",
  support: "Suporte",
};
