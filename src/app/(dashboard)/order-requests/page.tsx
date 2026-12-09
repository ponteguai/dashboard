import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, MessageSquare } from "lucide-react";
import { ApproveRequestForm, RejectRequestButton } from "@/components/whatsapp/order-request-actions";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { orderRequests } from "@/lib/api/assistant";
import { stores } from "@/lib/api/stores";
import type { OrderRequestStatus } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";
import { contactLabel, formatPhone, ORDER_REQUEST_STATUSES } from "@/lib/domain/assistant";
import { buildPageInfo, firstParam, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Pedidos sob consulta" };

export default async function OrderRequestsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  const rawStatus = firstParam(params.status);
  const status: OrderRequestStatus = ORDER_REQUEST_STATUSES.find((candidate) => candidate === rawStatus) ?? "pending";
  const request = pageRequest(params.page, params.pageSize);

  const [requestsPage, storeList] = await Promise.all([
    orderRequests.list(tenantId, { status, limit: request.fetchLimit, offset: request.offset }),
    stores.list(tenantId),
  ]);
  const { rows: visible, info } = buildPageInfo(request, requestsPage);
  const canWrite = session.can("orders:write");
  const storeName = (id: string) => storeList.find((store) => store.id === id)?.name ?? "Loja removida";

  const tabLabels: Record<OrderRequestStatus, string> = { pending: "Pendentes", approved: "Aprovados", rejected: "Recusados" };
  const tabs: TabItem[] = ORDER_REQUEST_STATUSES.map((value) => ({
    key: value,
    label: tabLabels[value],
    href: value === "pending" ? "/order-requests" : `/order-requests?status=${value}`,
  }));

  return (
    <>
      <PageHeader title="Pedidos sob consulta" description="Itens fora do catálogo que clientes pediram pelo WhatsApp. Defina os preços para criar o pedido." />
      <TabNav label="Situação das solicitações" items={tabs} active={status} />

      {visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardList aria-hidden="true" />}
            title={status === "pending" ? "Nenhuma solicitação pendente" : "Nenhuma solicitação nesta lista"}
            description={status === "pending" ? "Quando o agente registrar um pedido de item fora do catálogo, ele aparece aqui para você precificar." : undefined}
          />
        </Card>
      ) : (
        <ul className="space-y-4">
          {visible.map((item) => (
            <li key={item.id}>
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{contactLabel(item)}</CardTitle>
                    <StatusBadge kind="orderRequest" status={item.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {storeName(item.storeId)} · {formatDateTime(item.createdAt)}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span>{formatPhone(item.contactPhone)}</span>
                    {item.conversationId ? (
                      <Link href={`/conversations/${item.conversationId}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                        <MessageSquare aria-hidden="true" className="size-4" />
                        Ver conversa
                      </Link>
                    ) : null}
                  </div>

                  {item.status !== "pending" ? (
                    <ul className="space-y-1 text-sm">
                      {item.items.map((line, index) => (
                        <li key={index}>
                          <strong>{line.quantity}×</strong> {line.description}
                          {line.notes ? <span className="text-muted-foreground"> — {line.notes}</span> : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <ul className="space-y-1 text-sm">
                      {item.items.map((line, index) => (
                        <li key={index}>
                          {line.notes ? <span className="block text-xs text-muted-foreground">Obs.: {line.notes}</span> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  {item.notes ? <p className="whitespace-pre-wrap rounded-md bg-secondary/60 p-2 text-sm">{item.notes}</p> : null}

                  {item.status === "pending" && canWrite ? (
                    <div className="space-y-3 border-t border-border pt-4">
                      <ApproveRequestForm requestId={item.id} items={item.items} />
                      <div className="flex justify-end">
                        <RejectRequestButton requestId={item.id} contact={contactLabel(item)} />
                      </div>
                    </div>
                  ) : null}
                  {item.status === "pending" && !canWrite ? <p className="text-xs text-muted-foreground">Somente quem gerencia pedidos aprova ou recusa.</p> : null}

                  {item.status === "approved" && item.orderId ? (
                    <Link href={`/orders/${item.orderId}`} className="inline-flex text-sm font-medium text-primary hover:underline">
                      Ver pedido criado →
                    </Link>
                  ) : null}
                  {item.resolvedAt ? <p className="text-xs text-muted-foreground">Resolvido em {formatDateTime(item.resolvedAt)}</p> : null}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4">
        <Pagination basePath="/order-requests" searchParams={params} info={info} />
      </div>
    </>
  );
}
