"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm } from "@/lib/actions/form";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { getAppUrl } from "@/lib/app-url";
import { CONFLICT_MESSAGES } from "@/lib/api/errors";
import { team } from "@/lib/api/team";
import type { InviteRole, Role } from "@/lib/api/types";
import { buildInviteUrl } from "@/lib/domain/team";
import { changeRoleSchema, inviteSchema } from "@/lib/schemas/team";

function refreshTeam() {
  revalidatePath("/team");
  revalidatePath("/settings/billing");
}

export interface InviteResult {
  invite: { email: string; role: InviteRole; expiresAt: string; token: string; url: string };
}

/** Creates the invitation. The token (and so the link) exists only in this response. */
export async function inviteMemberAction(_previous: unknown, formData: FormData): Promise<ActionResult<InviteResult>> {
  const parsed = parseForm(inviteSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("team:manage", async ({ tenantId }) => {
    const created = await team.invite(tenantId, { email: parsed.data.email, role: parsed.data.role as InviteRole });
    refreshTeam();
    const url = buildInviteUrl(await getAppUrl(), created.token);
    return ok({
      message: "Convite criado.",
      invite: { email: created.email, role: created.role, expiresAt: created.expiresAt, token: created.token, url },
    });
  }, { conflict: CONFLICT_MESSAGES.member, conflictField: "email" });
}

export async function changeMemberRoleAction(membershipId: string, role: Role): Promise<ActionResult> {
  const parsed = changeRoleSchema.safeParse({ membershipId, role });
  if (!parsed.success) return fail("Dados inválidos.");

  return withTenant("team:manage", async ({ tenantId }) => {
    await team.changeRole(tenantId, parsed.data.membershipId, parsed.data.role);
    refreshTeam();
    return ok({ message: "Função atualizada." });
  });
}

/** Removes a member, or leaves the company when `isSelf`. */
export async function removeMemberAction(membershipId: string, isSelf: boolean): Promise<ActionResult> {
  const id = z.guid().safeParse(membershipId);
  if (!id.success) return fail("Dados inválidos.");

  return withTenant("read", async ({ tenantId }) => {
    await team.removeMember(tenantId, id.data);
    refreshTeam();
    if (isSelf) {
      revalidatePath("/", "layout");
      return ok({ message: "Você saiu da empresa.", redirectTo: "/" });
    }
    return ok({ message: "Membro removido." });
  });
}

export async function revokeInvitationAction(invitationId: string): Promise<ActionResult> {
  const id = z.guid().safeParse(invitationId);
  if (!id.success) return fail("Dados inválidos.");

  return withTenant("team:manage", async ({ tenantId }) => {
    await team.revokeInvitation(tenantId, id.data);
    refreshTeam();
    return ok({ message: "Convite revogado." });
  });
}
