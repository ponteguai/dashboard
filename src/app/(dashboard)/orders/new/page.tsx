import type { Metadata } from "next";
import { Store } from "lucide-react";
import Link from "next/link";
import { NoPermission } from "@/components/layout/no-permission";
import { OrderForm } from "@/components/orders/order-form";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { stores } from "@/lib/api/stores";
import { getSession } from "@/lib/auth/session";
import { firstParam, type SearchParams } from "@/lib/domain/pagination";
import { uuidOrUndefined } from "@/lib/domain/ids";

export const metadata: Metadata = { title: "Novo pedido" };

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await getSession();
  if (!session.can("orders:write")) return <NoPermission />;

  const storeList = await stores.list(session.tenant.tenantId);
  const defaultStoreId = uuidOrUndefined(firstParam((await searchParams).storeId));

  return (
    <>
      <PageHeader title="Novo pedido" description="Escolha a loja e o cliente e adicione itens do catálogo ou avulsos." back={{ href: "/orders", label: "Pedidos" }} />
      {storeList.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Store aria-hidden="true" />}
            title="Crie uma loja primeiro"
            description="Todo pedido pertence a uma loja."
            action={
              session.can("stores:manage") ? (
                <Link href="/stores" className={buttonVariants()}>
                  Criar loja
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <OrderForm stores={storeList.map(({ id, name }) => ({ id, name }))} defaultStoreId={defaultStoreId} />
      )}
    </>
  );
}
