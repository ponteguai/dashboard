import { apiFetch } from "./client";
import type { CreatedInvitation, Invitation, InviteRole, Member, Role } from "./types";

export const team = {
  members: (tenantId: string) => apiFetch<Member[]>("/team/members", { tenantId }),

  changeRole: (tenantId: string, membershipId: string, role: Role) =>
    apiFetch<{ id: string; role: Role }>(`/team/members/${membershipId}`, { method: "PATCH", tenantId, body: { role } }),

  /** Removes someone, or leaves the company when the membership is the caller's own. */
  removeMember: (tenantId: string, membershipId: string) => apiFetch<void>(`/team/members/${membershipId}`, { method: "DELETE", tenantId }),

  invitations: (tenantId: string) => apiFetch<Invitation[]>("/team/invitations", { tenantId }),

  invite: (tenantId: string, input: { email: string; role: InviteRole }) =>
    apiFetch<CreatedInvitation>("/team/invitations", { method: "POST", tenantId, body: input }),

  revokeInvitation: (tenantId: string, invitationId: string) => apiFetch<void>(`/team/invitations/${invitationId}`, { method: "DELETE", tenantId }),
};
