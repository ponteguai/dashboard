import type { Metadata } from "next";
import { NoPermission } from "@/components/layout/no-permission";
import { ProductForm } from "@/components/products/product-form";
import { PageHeader } from "@/components/ui/page-header";
import { stores } from "@/lib/api/stores";
import { getSession } from "@/lib/auth/session";
import { pickUploadStoreId, uploadsConfigFromEnv } from "@/lib/domain/uploads";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NewProductPage() {
  const session = await getSession();
  if (!session.can("catalog:write")) return <NoPermission />;
  const storeList = await stores.list(session.tenant.tenantId);

  return (
    <>
      <PageHeader title="Novo produto" back={{ href: "/products", label: "Produtos" }} description="Depois de criar, publique o produto nas lojas." />
      <ProductForm uploadStoreId={pickUploadStoreId(storeList)} uploads={uploadsConfigFromEnv()} />
    </>
  );
}
