import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FilterSubmitButton } from "@/components/layout/filter-submit-button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard } from "@/components/ui/stat-card";
import { admin } from "@/lib/api/admin";
import type { AdminAiUsageRow } from "@/lib/api/types";
import { monthLabel, usageText } from "@/lib/domain/admin";
import { currentUsageMonth, pickUsageMonth, planUsageLevel, usageBarWidth, usageMonthOptions, type PlanUsageLevel } from "@/lib/domain/admin-insights";
import { buildPageInfo, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { formatBRL } from "@/lib/format/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Uso de IA" };

const BAR: Record<PlanUsageLevel, string> = { unlimited: "bg-primary/40", ok: "bg-primary", warning: "bg-amber-500", over: "bg-destructive" };

function UsageCell({ label, usage }: { label: string; usage: AdminAiUsageRow["aiReplies"] }) {
  const level = planUsageLevel(usage.percentUsed);
  return (
    <div className="min-w-40 space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-sm tabular-nums">
        <span>{usageText(usage.used, usage.limit)}</span>
        {usage.percentUsed !== null ? <span className="text-xs text-muted-foreground">{usage.percentUsed}%</span> : null}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={usageBarWidth(usage.percentUsed)}
        aria-valuetext={usage.percentUsed === null ? `${usage.used}, sem limite` : `${usage.percentUsed}% do limite do plano`}
        className="h-2 overflow-hidden rounded-full bg-secondary"
      >
        <div className={cn("h-full rounded-full", BAR[level])} style={{ width: `${level === "unlimited" ? 0 : usageBarWidth(usage.percentUsed)}%` }} />
      </div>
      {level === "over" ? <Badge tone="danger">Deveria subir de plano</Badge> : level === "warning" ? <Badge tone="warning">Perto do limite</Badge> : null}
    </div>
  );
}

export default async function AdminAiUsagePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const month = pickUsageMonth(params.month) ?? currentUsageMonth();
  const request = pageRequest(params.page, params.pageSize);
  const usage = await admin.aiUsage({ month, limit: request.fetchLimit, offset: request.offset });
  const { rows, info } = buildPageInfo(request, { items: usage.items, total: usage.total });
  const options = usageMonthOptions();
  const unitCosts = `${formatBRL(usage.unitCostCents.aiReply)} por resposta + ${formatBRL(usage.unitCostCents.designRun)} por geração de design`;

  const columns: Column<AdminAiUsageRow>[] = [
    {
      key: "tenant",
      header: "Empresa",
      cell: (row) => (
        <div className="min-w-0">
          <Link href={`/admin/tenants/${row.tenant.id}`} className="block truncate font-medium text-primary hover:underline">
            {row.tenant.name}
          </Link>
          <span className="text-xs text-muted-foreground">
            Plano {row.plan.name}
            {row.tenant.status === "suspended" ? " · suspensa" : ""}
          </span>
        </div>
      ),
    },
    { key: "replies", header: "Respostas de IA", cell: (row) => <UsageCell label={`Respostas de IA de ${row.tenant.name}`} usage={row.aiReplies} /> },
    { key: "design", header: "Gerações de design", hideOnMobile: true, cell: (row) => <UsageCell label={`Gerações de design de ${row.tenant.name}`} usage={row.designRuns} /> },
    {
      key: "jobs",
      header: "Tarefas com problema",
      align: "right",
      hideOnMobile: true,
      cell: (row) =>
        row.aiJobs.dead + row.aiJobs.failed > 0 ? (
          <span className="tabular-nums" title={`${row.aiJobs.dead} mortas · ${row.aiJobs.failed} com falha`}>
            {row.aiJobs.dead + row.aiJobs.failed}
          </span>
        ) : (
          <span className="text-muted-foreground">0</span>
        ),
    },
    { key: "cost", header: "Custo estimado", align: "right", cell: (row) => <span className="whitespace-nowrap tabular-nums">{formatBRL(row.estimatedCostCents)}</span> },
  ];

  return (
    <>
      <PageHeader
        title="Uso de IA"
        description={`Consumo de IA por empresa no mês (horário de Brasília), comparado ao limite do plano atual de cada uma. O custo é uma estimativa (${unitCosts}), não a fatura dos provedores.`}
      />

      <form method="get" action="/admin/ai-usage" aria-label="Escolher o mês" className="mb-6 flex flex-wrap items-center gap-2">
        <label htmlFor="month" className="text-sm font-medium">
          Mês
        </label>
        <Select id="month" name="month" defaultValue={month} className="w-44">
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <FilterSubmitButton variant="secondary">
          <CalendarDays aria-hidden="true" />
          Ver mês
        </FilterSubmitButton>
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Respostas de IA" value={usage.totals.aiReplies} hint={monthLabel(usage.month)} />
        <StatCard label="Gerações de design" value={usage.totals.designRuns} hint={monthLabel(usage.month)} />
        <StatCard label="Custo estimado" value={formatBRL(usage.totals.estimatedCostCents)} hint="Estimativa" />
        <StatCard label="Tarefas de IA com problema" value={usage.totals.aiJobsDead + usage.totals.aiJobsFailed} hint={`${usage.totals.aiJobsDead} mortas · ${usage.totals.aiJobsFailed} com falha`} href="/admin/ai-jobs" />
      </div>

      <Card>
        <DataTable
          caption={`Uso de IA por empresa em ${monthLabel(usage.month)}`}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.tenant.id}
          empty={<EmptyState icon={<Sparkles aria-hidden="true" />} title="Nenhuma empresa" description="Ainda não há empresas na plataforma." />}
        />
        <Pagination basePath="/admin/ai-usage" searchParams={params} info={info} />
      </Card>
    </>
  );
}
