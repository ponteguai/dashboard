import type { Metadata } from "next";
import Link from "next/link";
import { PackageSearch, Plus, Search } from "lucide-react";
import { OrdersTable } from "@/components/orders/orders-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { orders } from "@/lib/api/orders";
import { stores } from "@/lib/api/stores";
import type { OrderStatus } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";
import { buildPageInfo, firstParam, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { uuidOrUndefined } from "@/lib/domain/ids";
import { ORDER_STATUS, ORDER_STATUSES } from "@/lib/domain/status";
import { parseTestFilter, TEST_FILTER_LABELS, TEST_FILTERS, testFilterQuery } from "@/lib/domain/test-mode";

export const metadata: Metadata = { title: "Pedidos" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  const q = firstParam(params.q);
  const rawStatus = firstParam(params.status);
  const status = ORDER_STATUSES.find((candidate) => candidate === rawStatus) as OrderStatus | undefined;
  const storeId = uuidOrUndefined(firstParam(params.storeId));
  const customerId = uuidOrUndefined(firstParam(params.customerId));
  const test = parseTestFilter(params.test);
  const request = pageRequest(params.page, params.pageSize);

  const [ordersPage, storeList] = await Promise.all([
    orders.list(tenantId, { q, status, storeId, customerId, test: testFilterQuery(test), limit: request.fetchLimit, offset: request.offset }),
    stores.list(tenantId),
  ]);
  const { rows: visible, info } = buildPageInfo(request, ordersPage);
  const filtered = Boolean(q || status || storeId || customerId || test !== "all");

  return (
    <>
      <PageHeader
        title="Pedidos"
        description="Acompanhe pagamentos e envios de cada pedido."
        actions={
          session.can("orders:write") ? (
            <Link href="/orders/new" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              Novo pedido
            </Link>
          ) : null
        }
      />

      <Card>
        <form method="get" action="/orders" role="search" aria-label="Filtrar pedidos" className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_12rem_12rem_auto]">
          {customerId ? <input type="hidden" name="customerId" value={customerId} /> : null}
          <div>
            <label htmlFor="q" className="sr-only">
              Buscar por referência ou cliente
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Referência ou nome do cliente" maxLength={100} />
          </div>
          <div>
            <label htmlFor="status" className="sr-only">
              Status
            </label>
            <Select id="status" name="status" defaultValue={status ?? ""}>
              <option value="">Todos os status</option>
              {ORDER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {ORDER_STATUS[value].label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="storeId" className="sr-only">
              Loja
            </label>
            <Select id="storeId" name="storeId" defaultValue={storeId ?? ""}>
              <option value="">Todas as lojas</option>
              {storeList.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="test" className="sr-only">
              Pedidos reais ou de teste
            </label>
            <Select id="test" name="test" defaultValue={test}>
              {TEST_FILTERS.map((value) => (
                <option key={value} value={value}>
                  {TEST_FILTER_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="secondary">
              <Search aria-hidden="true" />
              Filtrar
            </Button>
            {filtered ? (
              <Link href="/orders" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            ) : null}
          </div>
        </form>

        <OrdersTable
          orders={visible}
          empty={
            <EmptyState
              icon={<PackageSearch aria-hidden="true" />}
              title={filtered ? "Nenhum pedido encontrado" : "Nenhum pedido ainda"}
              description={filtered ? "Ajuste os filtros para ver outros pedidos." : "Crie o primeiro pedido ou aguarde os pedidos das suas lojas."}
              action={
                !filtered && session.can("orders:write") ? (
                  <Link href="/orders/new" className={buttonVariants()}>
                    Novo pedido
                  </Link>
                ) : undefined
              }
            />
          }
        />
        <Pagination basePath="/orders" searchParams={params} info={info} />
      </Card>
    </>
  );
}
