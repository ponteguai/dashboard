import type { Metadata } from "next";
import Link from "next/link";
import { ImageOff, PackageSearch, Plus } from "lucide-react";
import { SearchForm } from "@/components/forms/search-form";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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
import { MAX_BRAND_LENGTH, MAX_FILTER_TAGS, MAX_TAG_LENGTH, parseTagList } from "@/lib/schemas/products";

export const metadata: Metadata = { title: "Produtos" };

/** Tags shown per row; the rest collapse into "+N". */
const LIST_TAGS = 3;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const session = await getSession();

  const q = firstParam(params.q);
  const activeParam = firstParam(params.active);
  const active = activeParam === "true" ? true : activeParam === "false" ? false : undefined;
  const brand = firstParam(params.brand)?.slice(0, MAX_BRAND_LENGTH);
  const tagParam = firstParam(params.tag);
  const tags = parseTagList(tagParam ?? "").filter((tag) => tag.length <= MAX_TAG_LENGTH).slice(0, MAX_FILTER_TAGS);
  const request = pageRequest(params.page, params.pageSize);
  const tenantId = session.tenant.tenantId;

  const [page, facets] = await Promise.all([
    products.list(tenantId, { q, active, brand, tags, limit: request.fetchLimit, offset: request.offset }),
    products.facetsOrEmpty(tenantId),
  ]);
  const { rows: visible, info } = buildPageInfo(request, page);
  const filtered = Boolean(q || active !== undefined || brand || tags.length > 0);
  const sameBrand = (name: string) => name.toLocaleLowerCase("pt-BR") === brand?.toLocaleLowerCase("pt-BR");
  // A brand typed in the URL that is not in the facets still shows as selected
  const brandOptions = brand && !facets.brands.some((option) => sameBrand(option.name)) ? [{ name: brand, productCount: 0 }, ...facets.brands] : facets.brands;
  const selectedBrand = brandOptions.find((option) => sameBrand(option.name))?.name ?? "";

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
          <span className="text-xs text-muted-foreground">
            SKU {product.sku}
            {product.brand ? ` · ${product.brand}` : null}
          </span>
          {product.tags.length > 0 ? (
            <ul aria-label="Tags" className="mt-1 flex flex-wrap gap-1">
              {product.tags.slice(0, LIST_TAGS).map((tag) => (
                <li key={tag}>
                  <Badge className="px-2 font-normal">{tag}</Badge>
                </li>
              ))}
              {product.tags.length > LIST_TAGS ? (
                <li>
                  <Badge className="px-2 font-normal" title={product.tags.slice(LIST_TAGS).join(", ")}>
                    +{product.tags.length - LIST_TAGS}
                    <span className="sr-only"> tags: {product.tags.slice(LIST_TAGS).join(", ")}</span>
                  </Badge>
                </li>
              ) : null}
            </ul>
          ) : null}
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
        <SearchForm
          action="/products"
          label="Filtrar produtos"
          submitLabel="Filtrar"
          pendingLabel="Filtrando…"
          className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_12rem_11rem_auto]"
          extra={
            filtered ? (
              <Link href="/products" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            ) : null
          }
        >
          <div>
            <label htmlFor="q" className="sr-only">
              Buscar produto
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Nome, SKU ou marca" maxLength={100} />
          </div>
          <div>
            <label htmlFor="brand" className="sr-only">
              Marca
            </label>
            <Select id="brand" name="brand" defaultValue={selectedBrand}>
              <option value="">Todas as marcas</option>
              {brandOptions.map((option) => (
                <option key={option.name} value={option.name}>
                  {option.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="tag" className="sr-only">
              Tag (separe por vírgula para exigir todas)
            </label>
            <Input id="tag" name="tag" type="search" defaultValue={tagParam} placeholder="Tag" maxLength={200} list={facets.tags.length > 0 ? "tag-options" : undefined} autoComplete="off" />
            {facets.tags.length > 0 ? (
              <datalist id="tag-options">
                {facets.tags.map((option) => (
                  <option key={option.name} value={option.name} />
                ))}
              </datalist>
            ) : null}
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
        </SearchForm>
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
