import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { SearchForm } from "@/components/forms/search-form";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { customers } from "@/lib/api/customers";
import type { Customer } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";
import { buildPageInfo, firstParam, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { CUSTOMER_KIND } from "@/lib/domain/status";
import { formatDate } from "@/lib/format/date";

export const metadata: Metadata = { title: "Clientes" };

const columns: Column<Customer>[] = [
  {
    key: "name",
    header: "Nome",
    cell: (customer) => (
      <span className="inline-flex flex-wrap items-center gap-2">
        <Link href={`/customers/${customer.id}`} className="font-medium text-primary hover:underline">
          {customer.name}
        </Link>
        {customer.erasedAt ? <Badge tone="warning">Dados removidos</Badge> : null}
      </span>
    ),
  },
  { key: "contact", header: "Contato", hideOnMobile: true, cell: (customer) => <span className="break-all">{customer.email ?? customer.phone ?? "—"}</span> },
  { key: "kind", header: "Tipo", cell: (customer) => <Badge tone={customer.kind === "wholesale" ? "info" : "neutral"}>{CUSTOMER_KIND[customer.kind]}</Badge> },
  { key: "created", header: "Cadastro", hideOnMobile: true, cell: (customer) => formatDate(customer.createdAt) },
];

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const session = await getSession();
  const q = firstParam(params.q);
  const request = pageRequest(params.page, params.pageSize);

  const { rows: visible, info } = buildPageInfo(request, await customers.list(session.tenant.tenantId, { q, limit: request.fetchLimit, offset: request.offset }));

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Quem compra de você: varejo ou atacado."
        actions={
          session.can("customers:write") ? (
            <Link href="/customers/new" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              Novo cliente
            </Link>
          ) : null
        }
      />
      <Card>
        <SearchForm
          action="/customers"
          label="Buscar clientes"
          submitLabel="Buscar"
          pendingLabel="Buscando…"
          className="flex gap-2 border-b border-border p-4"
          extra={
            q ? (
              <Link href="/customers" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            ) : null
          }
        >
          <div className="flex-1">
            <label htmlFor="q" className="sr-only">
              Buscar cliente
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Nome, e-mail ou telefone" maxLength={100} />
          </div>
        </SearchForm>
        <DataTable
          caption="Clientes"
          columns={columns}
          rows={visible}
          rowKey={(customer) => customer.id}
          empty={
            <EmptyState
              icon={<Users aria-hidden="true" />}
              title={q ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"}
              description={q ? "Tente outro termo de busca." : "Cadastre seus clientes para criar pedidos para eles."}
              action={
                !q && session.can("customers:write") ? (
                  <Link href="/customers/new" className={buttonVariants()}>
                    Novo cliente
                  </Link>
                ) : undefined
              }
            />
          }
        />
        <Pagination basePath="/customers" searchParams={params} info={info} />
      </Card>
    </>
  );
}
