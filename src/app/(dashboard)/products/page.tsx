import type { Metadata } from "next";
import Link from "next/link";
import { ImageOff, PackageSearch, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { products } from "@/lib/api/products";
import type { Product } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";
import { buildPageInfo, firstParam, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { formatBRL } from "@/lib/format/money";

export const metadata: Metadata = { title: "Produtos" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const session = await getSession();

  const q = firstParam(params.q);
  const activeParam = firstParam(params.active);
  const active = activeParam === "true" ? true : activeParam === "false" ? false : undefined;
  const request = pageRequest(params.page, params.pageSize);

  const { rows: visible, info } = buildPageInfo(request, await products.list(session.tenant.tenantId, { q, active, limit: request.fetchLimit, offset: request.offset }));
  const filtered = Boolean(q || active !== undefined);

  const columns: Column<Product>[] = [
    {
      key: "image",
      header: <span className="sr-only">Imagem</span>,
      className: "w-14",
      cell: (product) =>
        product.imageUrls[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrls[0]} alt="" referrerPolicy="no-referrer" loading="lazy" className="size-10 rounded-md border border-border object-cover" />
        ) : (
          <span className="flex size-10 items-center justify-center rounded-md border border-dashed border-input text-muted-foreground">
            <ImageOff aria-hidden="true" className="size-4" />
          </span>
        ),
    },
    {
      key: "name",
      header: "Produto",
      cell: (product) => (
        <div className="min-w-0">
          <Link href={`/products/${product.id}`} className="block truncate font-medium text-primary hover:underline">
            {product.name}
          </Link>
          <span className="text-xs text-muted-foreground">SKU {product.sku}</span>
        </div>
      ),
    },
    { key: "retail", header: "Varejo", align: "right", cell: (product) => formatBRL(product.retailPriceCents) },
    {
      key: "wholesale",
      header: "Atacado",
      align: "right",
      hideOnMobile: true,
      cell: (product) => (product.wholesalePriceCents === null ? <span className="text-muted-foreground">—</span> : formatBRL(product.wholesalePriceCents)),
    },
    { key: "status", header: "Status", cell: (product) => (product.active ? <Badge tone="success">Ativo</Badge> : <Badge>Inativo</Badge>) },
  ];

  return (
    <>
      <PageHeader
        title="Produtos"
        description="Catálogo com preços de varejo e atacado."
        actions={
          session.can("catalog:write") ? (
            <Link href="/products/new" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              Novo produto
            </Link>
          ) : null
        }
      />
      <Card>
        <form method="get" action="/products" role="search" aria-label="Filtrar produtos" className="grid gap-3 border-b border-border p-4 sm:grid-cols-[1fr_12rem_auto]">
          <div>
            <label htmlFor="q" className="sr-only">
              Buscar produto
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Nome ou SKU" maxLength={100} />
          </div>
          <div>
            <label htmlFor="active" className="sr-only">
              Situação
            </label>
            <Select id="active" name="active" defaultValue={activeParam === "true" || activeParam === "false" ? activeParam : ""}>
              <option value="">Todos</option>
              <option value="true">Somente ativos</option>
              <option value="false">Somente inativos</option>
            </Select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="secondary">
              <Search aria-hidden="true" />
              Filtrar
            </Button>
            {filtered ? (
              <Link href="/products" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            ) : null}
          </div>
        </form>
        <DataTable
          caption="Produtos"
          columns={columns}
          rows={visible}
          rowKey={(product) => product.id}
          empty={
            <EmptyState
              icon={<PackageSearch aria-hidden="true" />}
              title={filtered ? "Nenhum produto encontrado" : "Nenhum produto cadastrado"}
              description={filtered ? "Ajuste a busca ou os filtros." : "Cadastre produtos para vendê-los nas lojas e em pedidos."}
              action={
                !filtered && session.can("catalog:write") ? (
                  <Link href="/products/new" className={buttonVariants()}>
                    Novo produto
                  </Link>
                ) : undefined
              }
            />
          }
        />
        <Pagination basePath="/products" searchParams={params} info={info} />
      </Card>
    </>
  );
}
