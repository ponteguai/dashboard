import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle, Search } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { FilterSubmitButton } from "@/components/layout/filter-submit-button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { admin } from "@/lib/api/admin";
import type { AdminChannel } from "@/lib/api/types";
import { pickFilter, searchText } from "@/lib/domain/admin";
import { attentionFilter, channelAttentionMeta, CHANNEL_STATUS_FILTERS } from "@/lib/domain/admin-insights";
import { INTEGRATION_LABEL } from "@/lib/domain/assistant";
import { buildPageInfo, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Canais de WhatsApp" };

const when = (value: string | null) => (value ? <span className="whitespace-nowrap">{formatDateTime(value)}</span> : <span className="text-muted-foreground">—</span>);

export default async function AdminChannelsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = searchText(params.q);
  const status = pickFilter(params.status, CHANNEL_STATUS_FILTERS);
  const attention = attentionFilter(params.attention);
  const request = pageRequest(params.page, params.pageSize);
  const { rows, info } = buildPageInfo(request, await admin.channels({ q, status, attention, limit: request.fetchLimit, offset: request.offset }));
  const filtered = Boolean(q || status || attention);

  const columns: Column<AdminChannel>[] = [
    {
      key: "channel",
      header: "Canal",
      cell: (channel) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{channel.name}</p>
          <p className="text-xs text-muted-foreground">
            {INTEGRATION_LABEL[channel.integration] ?? channel.integration}
            {channel.phoneNumber ? ` · ${channel.phoneNumber}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "tenant",
      header: "Empresa",
      cell: (channel) => (
        <div className="min-w-0">
          <Link href={`/admin/tenants/${channel.tenant.id}`} className="block truncate text-primary hover:underline">
            {channel.tenant.name}
          </Link>
          <span className="text-xs text-muted-foreground">Loja {channel.store.name}</span>
        </div>
      ),
    },
    { key: "status", header: "Situação", cell: (channel) => <StatusBadge kind="channel" status={channel.status} /> },
    {
      key: "agent",
      header: "Agente",
      hideOnMobile: true,
      cell: (channel) =>
        channel.agent ? (
          <div className="min-w-0">
            <p className="truncate">{channel.agent.name}</p>
            {channel.agent.active ? null : <span className="text-xs text-warning">Desativado</span>}
          </div>
        ) : (
          <span className="text-muted-foreground">Nenhum</span>
        ),
    },
    { key: "inbound", header: "Última recebida", hideOnMobile: true, cell: (channel) => when(channel.lastInboundAt) },
    { key: "outbound", header: "Última enviada", hideOnMobile: true, cell: (channel) => when(channel.lastOutboundAt) },
    { key: "human", header: "Aguardando pessoa", align: "right", hideOnMobile: true, cell: (channel) => channel.humanConversations },
    {
      key: "attention",
      header: "Atenção",
      cell: (channel) =>
        channel.attentionReasons.length === 0 ? (
          <Badge tone="success">Tudo certo</Badge>
        ) : (
          <div className="flex flex-wrap gap-1">
            {channel.attentionReasons.map((reason) => {
              const meta = channelAttentionMeta(reason);
              return (
                <Badge key={reason} tone={meta.tone} title={meta.hint}>
                  {meta.label}
                </Badge>
              );
            })}
          </div>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Canais de WhatsApp"
        description="Todos os números de WhatsApp das empresas, os que precisam de atenção primeiro: desconectados, sem agente, com agente desativado ou com mensagem de cliente sem resposta há mais de 15 minutos (últimas 24 h). A situação é a última registrada, não uma verificação ao vivo."
      />
      <Card>
        <form method="get" action="/admin/channels" role="search" aria-label="Filtrar canais" className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-[1fr_11rem_auto_auto]">
          <div>
            <label htmlFor="q" className="sr-only">
              Buscar canal
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Empresa, loja ou canal" maxLength={100} />
          </div>
          <div>
            <label htmlFor="status" className="sr-only">
              Situação
            </label>
            <Select id="status" name="status" defaultValue={status ?? ""}>
              <option value="">Todas as situações</option>
              {CHANNEL_STATUS_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="attention" value="1" defaultChecked={attention} className="size-4 accent-primary" />
            Só com atenção
          </label>
          <div className="flex gap-2">
            <FilterSubmitButton variant="secondary">
              <Search aria-hidden="true" />
              Filtrar
            </FilterSubmitButton>
            {filtered ? (
              <Link href="/admin/channels" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            ) : null}
          </div>
        </form>
        <DataTable
          caption="Canais de WhatsApp"
          columns={columns}
          rows={rows}
          rowKey={(channel) => channel.id}
          empty={
            <EmptyState
              icon={<MessageCircle aria-hidden="true" />}
              title={attention ? "Nenhum canal precisa de atenção" : filtered ? "Nenhum canal encontrado" : "Nenhum canal ainda"}
              description={filtered ? "Ajuste a busca ou os filtros." : undefined}
            />
          }
        />
        <Pagination basePath="/admin/channels" searchParams={params} info={info} />
      </Card>
    </>
  );
}
