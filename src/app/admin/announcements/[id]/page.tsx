import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { AnnouncementActions, AnnouncementProgressRefresh } from "@/components/admin/announcement-actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { admin } from "@/lib/api/admin";
import { isApiError } from "@/lib/api/errors";
import type { AdminAnnouncementFailure } from "@/lib/api/types";
import { announcementStatusMeta, audienceSizeText, audienceText, deliveryProgress, recipientRolesText } from "@/lib/domain/announcements";
import { formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Comunicado" };

export default async function AdminAnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [announcement, plans] = await Promise.all([
    admin.announcement(id).catch((error: unknown) => {
      if (isApiError(error) && (error.status === 404 || error.status === 400)) notFound();
      throw error;
    }),
    admin.plans(),
  ]);
  const planNames = Object.fromEntries(plans.items.map((plan) => [plan.key, plan.name]));
  const status = announcementStatusMeta(announcement.status);
  const audience = audienceText(announcement, planNames);
  const draft = announcement.status === "draft";
  const { counts } = announcement;
  const progress = deliveryProgress(counts);

  const failureColumns: Column<AdminAnnouncementFailure>[] = [
    {
      key: "tenant",
      header: "Empresa",
      cell: (failure) => (
        <Link href={`/admin/tenants/${failure.tenantId}`} className="font-medium text-primary hover:underline">
          {failure.tenantName ?? failure.tenantId}
        </Link>
      ),
    },
    { key: "email", header: "E-mail", cell: (failure) => <span className="break-all">{failure.email}</span> },
    {
      key: "status",
      header: "Situação",
      cell: (failure) => (failure.status === "failed" ? <Badge tone="danger">Falhou</Badge> : <Badge tone="warning">Vai tentar de novo</Badge>),
    },
    { key: "attempts", header: "Tentativas", align: "right", hideOnMobile: true, cell: (failure) => failure.attempts },
    { key: "error", header: "Erro do provedor", hideOnMobile: true, cell: (failure) => <span className="text-xs text-muted-foreground">{failure.error ?? "—"}</span> },
    { key: "updatedAt", header: "Quando", hideOnMobile: true, cell: (failure) => <span className="whitespace-nowrap">{formatDateTime(failure.updatedAt)}</span> },
  ];

  return (
    <>
      <PageHeader
        title={announcement.subject}
        back={{ href: "/admin/announcements", label: "Comunicados" }}
        meta={<Badge tone={status.tone}>{status.label}</Badge>}
        description={`${audience} · ${recipientRolesText(announcement.recipientRoles)} · criado em ${formatDateTime(announcement.createdAt)}`}
        actions={
          draft ? (
            <Link href={`/admin/announcements/${announcement.id}/edit`} className={buttonVariants({ variant: "outline" })}>
              <Pencil aria-hidden="true" />
              Editar rascunho
            </Link>
          ) : null
        }
      />

      <div className="space-y-6">
        {draft ? (
          <Card>
            <CardHeader className="sm:flex-col sm:items-start">
              <CardTitle>Enviar</CardTitle>
              <CardDescription>
                {announcement.audienceSize && announcement.audienceSize.emails > 0
                  ? `Hoje este comunicado iria para ${audienceSizeText(announcement.audienceSize)}. Confira a pré-visualização e envie um teste para você antes.`
                  : "Ninguém receberia este comunicado agora: nenhuma empresa do público tem proprietário com e-mail. Edite o público."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AnnouncementActions announcement={announcement} audience={audience} />
            </CardContent>
          </Card>
        ) : (
          <>
            {announcement.status === "sending" ? <AnnouncementProgressRefresh /> : null}
            {announcement.status === "failed" ? (
              <Alert tone="danger" title="Nenhum e-mail foi entregue">
                Todos os envios falharam. Veja os erros abaixo e verifique a configuração de e-mail da plataforma.
              </Alert>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-4">
              <StatCard label="Destinatários" value={counts.recipients} />
              <StatCard label="Enviados" value={counts.sent} />
              <StatCard label="Falhas" value={counts.failed} />
              <StatCard label="Na fila" value={counts.pending} />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-sm">
                <span>Progresso</span>
                <span className="tabular-nums">{progress}%</span>
              </div>
              <div role="progressbar" aria-label="Progresso do envio" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="h-2 overflow-hidden rounded-full bg-secondary">
                <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Envio pedido em {formatDateTime(announcement.sendRequestedAt)}
                {announcement.sentAt ? ` · concluído em ${formatDateTime(announcement.sentAt)}` : ""}
              </p>
            </div>
            <AnnouncementActions announcement={announcement} audience={audience} />
            {announcement.failures.length > 0 ? (
              <Card>
                <CardHeader className="sm:flex-col sm:items-start">
                  <CardTitle>Falhas de entrega</CardTitle>
                  <CardDescription>Cada endereço é tentado até 3 vezes, com 10 minutos entre as tentativas. Mostra as 100 mais recentes.</CardDescription>
                </CardHeader>
                <DataTable caption="Falhas de entrega" columns={failureColumns} rows={announcement.failures} rowKey={(failure) => `${failure.tenantId}-${failure.email}`} />
              </Card>
            ) : null}
          </>
        )}

        <Card>
          <CardHeader className="sm:flex-col sm:items-start">
            <CardTitle>Mensagem</CardTitle>
            <CardDescription>Texto como foi escrito. Use «Pré-visualizar» para ver o e-mail formatado.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm">
              <span className="text-muted-foreground">Assunto:</span> <strong>{announcement.subject}</strong>
            </p>
            <pre className="whitespace-pre-wrap break-words rounded-md bg-secondary p-4 font-sans text-sm">{announcement.body}</pre>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
