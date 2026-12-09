import type { Metadata } from "next";
import Link from "next/link";
import { Bot } from "lucide-react";
import { RetryAiJobButton } from "@/components/admin/retry-ai-job-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { admin } from "@/lib/api/admin";
import type { AdminAiJob } from "@/lib/api/types";
import { aiJobStatusLabel, AI_JOB_STATUS_FILTERS, isRetryableAiJob, pickFilter } from "@/lib/domain/admin";
import { buildPageInfo, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Tarefas de IA" };

export default async function AdminAiJobsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  // The API lists only dead and failed jobs: dead is the default
  const status = pickFilter(params.status, AI_JOB_STATUS_FILTERS) ?? "dead";
  const request = pageRequest(params.page, params.pageSize);
  const { rows, info } = buildPageInfo(request, await admin.aiJobs({ status, limit: request.fetchLimit, offset: request.offset }));

  const tabs: TabItem[] = AI_JOB_STATUS_FILTERS.map((option) => ({ key: option.value, label: option.value === "dead" ? "Mortas" : "Com falha", href: `/admin/ai-jobs?status=${option.value}` }));

  const columns: Column<AdminAiJob>[] = [
    {
      key: "job",
      header: "Tarefa",
      cell: (job) => (
        <div>
          <code className="text-xs">{job.id.slice(0, 8)}</code>
          <p className="text-xs text-muted-foreground">Conversa {job.conversationId.slice(0, 8)}</p>
        </div>
      ),
    },
    {
      key: "tenant",
      header: "Empresa",
      cell: (job) => (
        <Link href={`/admin/tenants/${job.tenantId}`} className="text-primary hover:underline">
          {job.tenantId.slice(0, 8)}
        </Link>
      ),
    },
    { key: "status", header: "Situação", cell: (job) => <Badge tone={job.status === "dead" ? "danger" : "warning"}>{aiJobStatusLabel(job.status)}</Badge> },
    { key: "attempts", header: "Tentativas", align: "right", hideOnMobile: true, cell: (job) => `${job.attempts}/${job.maxAttempts}` },
    { key: "error", header: "Último erro", hideOnMobile: true, className: "max-w-80", cell: (job) => <span className="line-clamp-2 break-words text-xs text-muted-foreground">{job.lastError ?? "—"}</span> },
    { key: "updated", header: "Atualizada", hideOnMobile: true, cell: (job) => <span className="whitespace-nowrap">{formatDateTime(job.updatedAt)}</span> },
    { key: "action", header: <span className="sr-only">Ação</span>, align: "right", cell: (job) => (isRetryableAiJob(job.status) ? <RetryAiJobButton jobId={job.id} /> : null) },
  ];

  return (
    <>
      <PageHeader title="Tarefas de IA" description="Respostas do atendimento por IA que esgotaram as tentativas ou falharam. Reenfileirar só é possível quando a conversa não tem outra tarefa na fila." />
      <TabNav label="Situação das tarefas" items={tabs} active={status} />
      <Card>
        <DataTable
          caption="Tarefas de IA com problema"
          columns={columns}
          rows={rows}
          rowKey={(job) => job.id}
          empty={<EmptyState icon={<Bot aria-hidden="true" />} title="Nenhuma tarefa nesta situação" description="Tudo certo por aqui." />}
        />
        <Pagination basePath="/admin/ai-jobs" searchParams={params} info={info} />
      </Card>
    </>
  );
}
