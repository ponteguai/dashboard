import type { Metadata } from "next";
import { NoPermission } from "@/components/layout/no-permission";
import { ProductForm } from "@/components/products/product-form";
import { PageHeader } from "@/components/ui/page-header";
import { products } from "@/lib/api/products";
import { stores } from "@/lib/api/stores";
import { getSession } from "@/lib/auth/session";
import { pickUploadStoreId, uploadsConfigFromEnv } from "@/lib/domain/uploads";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NewProductPage() {
  const session = await getSession();
  if (!session.can("catalog:write")) return <NoPermission />;
  const [storeList, facets] = await Promise.all([stores.list(session.tenant.tenantId), products.facetsOrEmpty(session.tenant.tenantId)]);

  return (
    <>
      <PageHeader title="Novo produto" back={{ href: "/products", label: "Produtos" }} description="Depois de criar, publique o produto nas lojas." />
      <ProductForm facets={facets} uploadStoreId={pickUploadStoreId(storeList)} uploads={uploadsConfigFromEnv()} />
    </>
  );
}
