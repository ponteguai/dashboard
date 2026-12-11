"use client";

import { useState } from "react";
import { Loader2, MailPlus, Trash2 } from "lucide-react";
import { inviteMemberAction, revokeInvitationAction } from "@/app/(dashboard)/team/actions";
import { FormError } from "@/components/forms/form-error";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { CopyButton } from "@/components/ui/copy-button";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFormAction } from "@/hooks/use-form-action";
import { useRunAction } from "@/hooks/use-run-action";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import type { Invitation, InviteRole, Role } from "@/lib/api/types";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { expiryLabel, invitableRoles, ROLE_DESCRIPTIONS } from "@/lib/domain/team";
import { formatDateTime } from "@/lib/format/date";
import { inviteSchema } from "@/lib/schemas/team";

export function InviteForm({ actorRole }: { actorRole: Role }) {
  const roles = invitableRoles(actorRole);
  const [role, setRole] = useState<InviteRole>(roles.includes("operator") ? "operator" : (roles[0] ?? "support"));
  const action = useFormAction(inviteMemberAction, { successMessage: "Convite criado." });
  const form = useClientValidation(action, validateWith(inviteSchema));
  const invite = action.state?.ok ? action.state.invite : null;
  const emailError = form.fieldError("email");
  const roleError = form.fieldError("role");

  return (
    <Card>
      <CardHeader className="sm:flex-col sm:items-start">
        <CardTitle>Convidar pessoa</CardTitle>
        <CardDescription>
          A pessoa recebe um e-mail com o link (válido por 7 dias) e entra com a conta do mesmo e-mail. Proprietários não são convidados: promova um membro existente.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate className="grid gap-4 sm:grid-cols-[1fr_14rem_auto] sm:items-start">
          <FormField label="E-mail" htmlFor="invite-email" error={emailError} required>
            <Input {...fieldAria("invite-email", { error: emailError })} name="email" type="email" placeholder="pessoa@empresa.com.br" autoComplete="off" maxLength={254} required />
          </FormField>
          <FormField label="Função" htmlFor="invite-role" error={roleError} hint={ROLE_DESCRIPTIONS[role]}>
            <Select {...fieldAria("invite-role", { hint: true, error: roleError })} name="role" value={role} onChange={(event) => setRole(event.target.value as InviteRole)}>
              {roles.map((option) => (
                <option key={option} value={option}>
                  {ROLE_LABELS[option]}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="sm:pt-[1.625rem]">
            <SubmitButton pending={action.pending} pendingLabel="Convidando…">
              <MailPlus aria-hidden="true" />
              Convidar
            </SubmitButton>
          </div>
        </form>
        <FormError state={action.state} />

        {invite ? (
          <Alert tone="success" title={`Convite criado para ${invite.email}`}>
            <p>Enviamos o link por e-mail. Se preferir, copie e envie por outro canal:</p>
            <div className="mt-2 flex items-center gap-2">
              <input
                readOnly
                aria-label="Link do convite"
                value={invite.url}
                onFocus={(event) => event.currentTarget.select()}
                className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-white px-3 text-xs"
              />
              <CopyButton value={invite.url} ariaLabel="Copiar link do convite" size="icon-sm" />
            </div>
            <p className="mt-2 font-medium">Este link aparece só agora: ele não pode ser consultado depois. Se perder, revogue o convite e crie outro.</p>
          </Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}

function InvitationRow({ invitation, now }: { invitation: Invitation; now: string }) {
  const { run, pending } = useRunAction();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const reference = new Date(now);
  const expired = new Date(invitation.expiresAt).getTime() <= reference.getTime();

  return (
    <TableRow>
      <TableCell className="break-all font-medium">{invitation.email}</TableCell>
      <TableCell>
        <Badge tone="info">{ROLE_LABELS[invitation.role]}</Badge>
      </TableCell>
      <TableCell>
        <span className={expired ? "text-destructive" : undefined}>{expiryLabel(invitation.expiresAt, reference)}</span>
        <span className="block text-xs text-muted-foreground">{formatDateTime(invitation.expiresAt)}</span>
      </TableCell>
      <TableCell className="text-right">
        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={pending} aria-busy={pending} onClick={() => setConfirmOpen(true)}>
          {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Trash2 aria-hidden="true" />}
          Revogar
        </Button>
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={`Revogar o convite de ${invitation.email}?`}
          description="O link enviado deixa de funcionar. Você pode convidar a pessoa novamente depois."
          confirmLabel="Revogar convite"
          destructive
          pending={pending}
          onConfirm={() => run(() => revokeInvitationAction(invitation.id), { onSuccess: () => setConfirmOpen(false) })}
        />
      </TableCell>
    </TableRow>
  );
}

/** `now` is the server's current time (ISO), so labels render the same on server and client. */
export function InvitationsTable({ invitations, now }: { invitations: Invitation[]; now: string }) {
  return (
    <Table>
      <caption className="sr-only">Convites pendentes</caption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>E-mail</TableHead>
          <TableHead>Função</TableHead>
          <TableHead>Validade</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Ações</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {invitations.map((invitation) => (
          <InvitationRow key={invitation.id} invitation={invitation} now={now} />
        ))}
      </TableBody>
    </Table>
  );
}
