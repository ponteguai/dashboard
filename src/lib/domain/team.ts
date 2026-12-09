import type { InviteRole, Member, Role } from "@/lib/api/types";
import { ROLES } from "@/lib/api/types";
import { can } from "@/lib/auth/permissions";

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  owner: "Controle total, inclusive assinatura e transferência da empresa.",
  admin: "Gerencia lojas, pagamentos, equipe, assinatura e canais de WhatsApp.",
  operator: "Cuida de catálogo, clientes, pedidos e envios.",
  support: "Consulta, atualiza envios e atende conversas.",
};

export const INVITE_ROLES: readonly InviteRole[] = ["admin", "operator", "support"];

/** Roles a person may be invited as (owners are promoted from existing members, never invited). */
export function invitableRoles(actor: Role): InviteRole[] {
  return can(actor, "team:manage") ? [...INVITE_ROLES] : [];
}

/**
 * Roles `actor` may set on a member who currently has `target` (same rules as the API's `assertCanAssignRole`):
 * needs `team:manage`, and only an owner may grant or take away the owner role.
 */
export function assignableRoles(actor: Role, target: Role): Role[] {
  if (!can(actor, "team:manage")) return [];
  if (target === "owner" && actor !== "owner") return [];
  return ROLES.filter((role) => role !== "owner" || actor === "owner");
}

/** Mirror of the API's `assertCanRemove`: anyone may leave; removing others needs `team:manage`, owners only by owners. */
export function canRemoveMember(actor: Role, target: Role, isSelf: boolean): boolean {
  if (isSelf) return true;
  if (!can(actor, "team:manage")) return false;
  return target !== "owner" || actor === "owner";
}

export function ownerCount(members: Pick<Member, "role">[]): number {
  return members.filter((member) => member.role === "owner").length;
}

/** A tenant always keeps one owner: that member can be neither demoted nor removed. */
export function isLastOwner(members: Pick<Member, "role">[], member: Pick<Member, "role">): boolean {
  return member.role === "owner" && ownerCount(members) <= 1;
}

/** Link of the invitation page; the API e-mails the same URL. */
export function buildInviteUrl(appUrl: string, token: string): string {
  return `${appUrl.trim().replace(/\/+$/, "")}/invite?token=${encodeURIComponent(token)}`;
}

/** Whole days left until `expiresAt` (0 when it is today, negative once expired). */
export function daysUntil(expiresAt: string | Date, now: Date = new Date()): number {
  const target = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  return Math.floor((target.getTime() - now.getTime()) / 86_400_000);
}

export function expiryLabel(expiresAt: string | Date, now: Date = new Date()): string {
  const target = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (target.getTime() <= now.getTime()) return "Expirado";
  const days = daysUntil(target, now);
  if (days <= 0) return "Expira hoje";
  return days === 1 ? "Expira em 1 dia" : `Expira em ${days} dias`;
}

/** Display name of a member: name, else e-mail, else a placeholder. */
export function memberLabel(member: Pick<Member, "name" | "email">): string {
  return member.name?.trim() || member.email || "Usuário sem nome";
}
