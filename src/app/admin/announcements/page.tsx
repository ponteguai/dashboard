import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { admin } from "@/lib/api/admin";
import type { AdminAnnouncement } from "@/lib/api/types";
import { pickFilter } from "@/lib/domain/admin";
import { ANNOUNCEMENT_STATUS_FILTERS, announcementStatusMeta, audienceText } from "@/lib/domain/announcements";
import { buildPageInfo, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Comunicados" };

export default async function AdminAnnouncementsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const status = pickFilter(params.status, ANNOUNCEMENT_STATUS_FILTERS);
  const request = pageRequest(params.page, params.pageSize);
  const [page, plans] = await Promise.all([admin.announcements({ status, limit: request.fetchLimit, offset: request.offset }), admin.plans()]);
  const { rows, info } = buildPageInfo(request, page);
  const planNames = Object.fromEntries(plans.items.map((plan) => [plan.key, plan.name]));

  const tabs: TabItem[] = [{ key: "all", label: "Todos", href: "/admin/announcements" }, ...ANNOUNCEMENT_STATUS_FILTERS.map((option) => ({ key: option.value, label: option.label, href: `/admin/announcements?status=${option.value}` }))];

  const columns: Column<AdminAnnouncement>[] = [
    {
      key: "subject",
      header: "Assunto",
      cell: (announcement) => (
        <div className="min-w-0">
          <Link href={`/admin/announcements/${announcement.id}`} className="block truncate font-medium text-primary hover:underline">
            {announcement.subject}
          </Link>
          <span className="text-xs text-muted-foreground">Criado em {formatDateTime(announcement.createdAt)}</span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Situação",
      cell: (announcement) => {
        const meta = announcementStatusMeta(announcement.status);
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    { key: "audience", header: "Público", hideOnMobile: true, cell: (announcement) => audienceText(announcement, planNames) },
    {
      key: "delivered",
      header: "Enviados",
      align: "right",
      cell: (announcement) => (announcement.status === "draft" ? "—" : <span className="tabular-nums">{`${announcement.counts.sent} de ${announcement.counts.recipients}`}</span>),
    },
    {
      key: "failed",
      header: "Falhas",
      align: "right",
      cell: (announcement) =>
        announcement.counts.failed > 0 ? <span className="font-medium tabular-nums text-destructive">{announcement.counts.failed}</span> : <span className="text-muted-foreground">—</span>,
    },
    { key: "sentAt", header: "Concluído em", hideOnMobile: true, cell: (announcement) => (announcement.sentAt ? <span className="whitespace-nowrap">{formatDateTime(announcement.sentAt)}</span> : "—") },
  ];

  return (
    <>
      <PageHeader
        title="Comunicados"
        description="Avisos por e-mail aos responsáveis pelas lojas: manutenções, novos preços. Escreva um rascunho, confira a pré-visualização, envie um teste para você e só então envie."
        actions={
          <Button asChild>
            <Link href="/admin/announcements/new">
              <Plus aria-hidden="true" />
              Novo comunicado
            </Link>
          </Button>
        }
      />
      <TabNav label="Situação dos comunicados" items={tabs} active={status ?? "all"} />
      <Card>
        <DataTable
          caption="Comunicados"
          columns={columns}
          rows={rows}
          rowKey={(announcement) => announcement.id}
          empty={<EmptyState icon={<Megaphone aria-hidden="true" />} title={status ? "Nenhum comunicado nesta situação" : "Nenhum comunicado ainda"} />}
        />
        <Pagination basePath="/admin/announcements" searchParams={params} info={info} />
      </Card>
    </>
  );
}
