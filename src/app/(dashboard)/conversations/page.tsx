import type { Metadata } from "next";
import Link from "next/link";
import { MessagesSquare, Search } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { FilterSubmitButton } from "@/components/layout/filter-submit-button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { channels, conversations } from "@/lib/api/assistant";
import type { Conversation, ConversationStatus } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";
import { CONVERSATION_STATUS, CONVERSATION_STATUSES, contactLabel, formatPhone } from "@/lib/domain/assistant";
import { uuidOrUndefined } from "@/lib/domain/ids";
import { buildPageInfo, firstParam, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Conversas" };

export default async function ConversationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  const rawStatus = firstParam(params.status);
  const status = CONVERSATION_STATUSES.find((candidate) => candidate === rawStatus) as ConversationStatus | undefined;
  const channelId = uuidOrUndefined(firstParam(params.channelId));
  const request = pageRequest(params.page, params.pageSize);

  const [conversationsPage, channelList] = await Promise.all([
    conversations.list(tenantId, { status, limit: request.fetchLimit, offset: request.offset }),
    channels.list(tenantId),
  ]);
  // The API filters by status only. With a channel filter the total no longer describes what is shown, so it is dropped
  const { rows: page, info } = buildPageInfo(request, channelId ? { ...conversationsPage, total: null } : conversationsPage);
  const visible = channelId ? page.filter((conversation) => conversation.channelId === channelId) : page;
  const channelName = (id: string) => channelList.find((channel) => channel.id === id)?.name ?? "Canal removido";
  const filtered = Boolean(status || channelId);

  const columns: Column<Conversation>[] = [
    {
      key: "contact",
      header: "Contato",
      cell: (conversation) => (
        <Link href={`/conversations/${conversation.id}`} className="block min-w-0 hover:underline">
          <span className="block truncate font-medium text-primary">{contactLabel(conversation)}</span>
          {conversation.contactName ? <span className="text-xs text-muted-foreground">{formatPhone(conversation.contactPhone)}</span> : null}
        </Link>
      ),
    },
    { key: "channel", header: "Canal", hideOnMobile: true, cell: (conversation) => channelName(conversation.channelId) },
    { key: "status", header: "Status", cell: (conversation) => <StatusBadge kind="conversation" status={conversation.status} /> },
    { key: "last", header: "Última mensagem", cell: (conversation) => <span className="whitespace-nowrap">{formatDateTime(conversation.lastMessageAt)}</span> },
  ];

  return (
    <>
      <PageHeader title="Conversas" description="Atendimentos do WhatsApp: com o agente, com a equipe ou encerrados." />
      <Card>
        <form method="get" action="/conversations" role="search" aria-label="Filtrar conversas" className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-[12rem_14rem_auto]">
          <div>
            <label htmlFor="status" className="sr-only">
              Status
            </label>
            <Select id="status" name="status" defaultValue={status ?? ""}>
              <option value="">Todos os status</option>
              {CONVERSATION_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {CONVERSATION_STATUS[value].label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="channelId" className="sr-only">
              Canal
            </label>
            <Select id="channelId" name="channelId" defaultValue={channelId ?? ""}>
              <option value="">Todos os canais</option>
              {channelList.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex gap-2">
            <FilterSubmitButton variant="secondary">
              <Search aria-hidden="true" />
              Filtrar
            </FilterSubmitButton>
            {filtered ? (
              <Link href="/conversations" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            ) : null}
          </div>
        </form>
        <DataTable
          caption="Conversas"
          columns={columns}
          rows={visible}
          rowKey={(conversation) => conversation.id}
          empty={
            <EmptyState
              icon={<MessagesSquare aria-hidden="true" />}
              title={filtered ? "Nenhuma conversa encontrada" : "Nenhuma conversa ainda"}
              description={filtered ? "Ajuste os filtros ou veja a próxima página." : "As conversas aparecem aqui quando clientes escrevem para um canal conectado."}
            />
          }
        />
        {channelId ? <p className="border-t border-border px-4 pt-3 text-xs text-muted-foreground">O filtro por canal é aplicado só às conversas desta página; por isso não há total geral.</p> : null}
        <Pagination basePath="/conversations" searchParams={params} info={info} />
      </Card>
    </>
  );
}
