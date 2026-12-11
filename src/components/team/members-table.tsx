"use client";

import { useState } from "react";
import { Loader2, LogOut, UserMinus } from "lucide-react";
import { changeMemberRoleAction, removeMemberAction } from "@/app/(dashboard)/team/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRunAction } from "@/hooks/use-run-action";
import type { Member, Role } from "@/lib/api/types";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { assignableRoles, canRemoveMember, isLastOwner, memberLabel } from "@/lib/domain/team";
import { formatDate } from "@/lib/format/date";

const ROLE_TONE: Record<Role, "info" | "success" | "warning" | "neutral"> = { owner: "success", admin: "info", operator: "neutral", support: "neutral" };

function MemberRow({ member, members, actorRole, currentUserId }: { member: Member; members: Member[]; actorRole: Role; currentUserId: string }) {
  const { run, pending } = useRunAction();
  const [role, setRole] = useState<Role>(member.role);
  const [confirm, setConfirm] = useState<"remove" | "owner" | null>(null);

  const isSelf = member.userId === currentUserId;
  const lastOwner = isLastOwner(members, member);
  const options = lastOwner ? [] : assignableRoles(actorRole, member.role);
  const removable = canRemoveMember(actorRole, member.role, isSelf) && !lastOwner;
  const changed = role !== member.role;
  const touchesOwner = changed && (role === "owner" || member.role === "owner");

  const saveRole = () => run(() => changeMemberRoleAction(member.id, role), { onSuccess: () => setConfirm(null) });

  return (
    <TableRow>
      <TableCell>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {memberLabel(member)}
            {isSelf ? <Badge>Você</Badge> : null}
          </p>
          <p className="break-all text-xs text-muted-foreground md:hidden">{member.email ?? "—"}</p>
        </div>
      </TableCell>
      <TableCell className="hidden break-all md:table-cell">{member.email ?? "—"}</TableCell>
      <TableCell>
        {options.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor={`role-${member.id}`}>
              Função de {memberLabel(member)}
            </label>
            <Select id={`role-${member.id}`} value={role} disabled={pending} onChange={(event) => setRole(event.target.value as Role)} className="h-9 w-40">
              {options.map((option) => (
                <option key={option} value={option}>
                  {ROLE_LABELS[option]}
                </option>
              ))}
            </Select>
            {changed ? (
              <Button size="sm" disabled={pending} aria-busy={pending} onClick={() => (touchesOwner ? setConfirm("owner") : saveRole())}>
                {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
                {pending ? "Salvando…" : "Salvar"}
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-1">
            <Badge tone={ROLE_TONE[member.role]}>{ROLE_LABELS[member.role]}</Badge>
            {lastOwner ? <p className="text-xs text-muted-foreground">Único proprietário: promova outro membro antes de alterar.</p> : null}
          </div>
        )}
      </TableCell>
      <TableCell className="hidden whitespace-nowrap sm:table-cell">{formatDate(member.createdAt)}</TableCell>
      <TableCell className="text-right">
        {removable ? (
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={pending} aria-busy={pending} onClick={() => setConfirm("remove")}>
            {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : isSelf ? <LogOut aria-hidden="true" /> : <UserMinus aria-hidden="true" />}
            {isSelf ? "Sair" : "Remover"}
          </Button>
        ) : null}
        <ConfirmDialog
          open={confirm === "remove"}
          onOpenChange={(open) => !open && setConfirm(null)}
          title={isSelf ? "Sair desta empresa?" : `Remover ${memberLabel(member)}?`}
          description={
            isSelf
              ? "Você perde o acesso à empresa. Só volta se alguém da equipe convidar você novamente."
              : "A pessoa perde o acesso à empresa imediatamente. Ela pode ser convidada de novo depois."
          }
          confirmLabel={isSelf ? "Sair da empresa" : "Remover membro"}
          destructive
          pending={pending}
          onConfirm={() => run(() => removeMemberAction(member.id, isSelf), { onSuccess: () => setConfirm(null) })}
        />
        <ConfirmDialog
          open={confirm === "owner"}
          onOpenChange={(open) => !open && setConfirm(null)}
          title="Alterar função de proprietário?"
          description={
            role === "owner"
              ? `${memberLabel(member)} passará a ser proprietário, com controle total da empresa, inclusive assinatura.`
              : `${memberLabel(member)} deixará de ser proprietário e perderá o controle total da empresa.`
          }
          confirmLabel="Confirmar alteração"
          pending={pending}
          onConfirm={saveRole}
        />
      </TableCell>
    </TableRow>
  );
}

interface MembersTableProps {
  members: Member[];
  actorRole: Role;
  currentUserId: string;
}

export function MembersTable({ members, actorRole, currentUserId }: MembersTableProps) {
  return (
    <Table>
      <caption className="sr-only">Membros da equipe</caption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Nome</TableHead>
          <TableHead className="hidden md:table-cell">E-mail</TableHead>
          <TableHead>Função</TableHead>
          <TableHead className="hidden sm:table-cell">Entrou em</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Ações</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((member) => (
          <MemberRow key={`${member.id}-${member.role}`} member={member} members={members} actorRole={actorRole} currentUserId={currentUserId} />
        ))}
      </TableBody>
    </Table>
  );
}
