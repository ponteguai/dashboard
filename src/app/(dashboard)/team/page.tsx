import type { Metadata } from "next";
import { Users } from "lucide-react";
import { InvitationsTable, InviteForm } from "@/components/team/invitations";
import { MembersTable } from "@/components/team/members-table";
import { Alert } from "@/components/ui/alert";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { team } from "@/lib/api/team";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Equipe" };

export default async function TeamPage() {
  const session = await getSession();
  const tenantId = session.tenant.tenantId;
  const canManage = session.can("team:manage");

  const [members, invitations] = await Promise.all([team.members(tenantId), canManage ? team.invitations(tenantId) : Promise.resolve([])]);

  return (
    <>
      <PageHeader title="Equipe" description={`Quem acessa ${session.tenant.tenantName}. Seu papel: ${ROLE_LABELS[session.role]}.`} />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Membros</CardTitle>
            <span className="text-sm text-muted-foreground">
              {members.length} {members.length === 1 ? "pessoa" : "pessoas"}
            </span>
          </CardHeader>
          <MembersTable members={members} actorRole={session.role} currentUserId={session.user.id} />
        </Card>

        {canManage ? (
          <>
            <InviteForm actorRole={session.role} />
            <Card>
              <CardHeader>
                <CardTitle>Convites pendentes</CardTitle>
                <span className="text-sm text-muted-foreground">Cada convite ocupa uma vaga do seu plano até ser aceito ou revogado.</span>
              </CardHeader>
              {invitations.length === 0 ? (
                <EmptyState icon={<Users aria-hidden="true" />} title="Nenhum convite pendente" description="Convites enviados e ainda não aceitos aparecem aqui." />
              ) : (
                <InvitationsTable invitations={invitations} now={new Date().toISOString()} />
              )}
            </Card>
          </>
        ) : (
          <Alert tone="info">
            Somente proprietários e administradores convidam pessoas e alteram funções. Você pode sair da empresa pelo botão “Sair” na sua linha.
          </Alert>
        )}
      </div>
    </>
  );
}
