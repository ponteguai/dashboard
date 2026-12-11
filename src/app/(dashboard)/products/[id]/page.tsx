import type { Metadata } from "next";
import Link from "next/link";
import { ProductForm } from "@/components/products/product-form";
import { StorePublicationRow } from "@/components/products/store-publication-row";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { orNotFound } from "@/lib/api/load";
import { products } from "@/lib/api/products";
import { stores } from "@/lib/api/stores";
import { getSession } from "@/lib/auth/session";
import { pickUploadStoreId, uploadsConfigFromEnv } from "@/lib/domain/uploads";

export const metadata: Metadata = { title: "Produto" };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  const product = await orNotFound(products.get(tenantId, id));
  const storeList = await stores.list(tenantId);
  const canWrite = session.can("catalog:write");
  const [catalogs, facets] = await Promise.all([
    Promise.all(storeList.map((store) => stores.listProducts(tenantId, store.id))),
    canWrite ? products.facetsOrEmpty(tenantId) : undefined,
  ]);
  const uploadsConfig = uploadsConfigFromEnv();

  return (
    <>
      <PageHeader
        title={product.name}
        back={{ href: "/products", label: "Produtos" }}
        description={`SKU ${product.sku}`}
        meta={product.active ? <Badge tone="success">Ativo</Badge> : <Badge>Inativo</Badge>}
      />
      <div className="space-y-6">
        <ProductForm key={JSON.stringify(product)} product={product} readOnly={!canWrite} facets={facets} uploadStoreId={pickUploadStoreId(storeList)} uploads={uploadsConfig} />

        <Card>
          <CardHeader className="sm:flex-col sm:items-start">
            <CardTitle>Publicação nas lojas</CardTitle>
            <CardDescription>Escolha em quais lojas o produto aparece, se está visível, o preço específico da loja e a posição na vitrine.</CardDescription>
          </CardHeader>
          <CardContent>
            {!product.active ? <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-warning">Produto inativo: não aparece em nenhuma loja enquanto estiver desativado.</p> : null}
            {storeList.length === 0 ? (
              <EmptyState
                title="Nenhuma loja criada"
                description="Crie uma loja para publicar este produto."
                action={
                  session.can("stores:manage") ? (
                    <Link href="/stores" className={buttonVariants({ variant: "outline" })}>
                      Ir para lojas
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <ul className="space-y-3">
                {storeList.map((store, index) => {
                  const entry = catalogs[index]?.find((candidate) => candidate.productId === product.id) ?? null;
                  return (
                    <StorePublicationRow
                      key={`${store.id}-${entry?.position}-${entry?.visible}-${entry?.priceCents}`}
                      storeId={store.id}
                      storeName={store.name}
                      productId={product.id}
                      retailPriceCents={product.retailPriceCents}
                      entry={entry}
                      canWrite={canWrite}
                    />
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
