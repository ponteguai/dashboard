import type { Metadata } from "next";
import Link from "next/link";
import { Store as StoreIcon } from "lucide-react";
import { CreateStoreForm } from "@/components/stores/create-store-form";
import { TestModeBadge } from "@/components/stores/test-mode-banner";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { stores } from "@/lib/api/stores";
import type { Store } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";
import { formatDate } from "@/lib/format/date";
import { platformAddressLabel, trackingUrlConfigFromEnv } from "@/lib/domain/urls";
import { STRONG_TEST_WARNING, storeTestWarning } from "@/lib/domain/test-mode";

export const metadata: Metadata = { title: "Lojas" };

const columns: Column<Store>[] = [
  {
    key: "name",
    header: "Loja",
    cell: (store) => (
      <Link href={`/stores/${store.id}`} className="font-medium text-primary hover:underline">
        {store.name}
      </Link>
    ),
  },
  { key: "slug", header: "Endereço", cell: (store) => <code className="text-xs">{platformAddressLabel(store.slug, trackingUrlConfigFromEnv()) ?? `/${store.slug}`}</code> },
  {
    key: "status",
    header: "Status",
    cell: (store) => {
      // The list does not know each store's domains: the platform address being configured is what makes a store reachable here
      const level = storeTestWarning({
        paymentsMode: store.paymentsMode,
        status: store.status,
        hasActiveCustomDomain: false,
        publicAddressConfigured: platformAddressLabel(store.slug, trackingUrlConfigFromEnv()) !== null,
      });
      return (
        <span className="flex flex-col items-start gap-1">
          <span className="flex flex-wrap items-center gap-1">
            <StatusBadge kind="store" status={store.status} />
            <TestModeBadge paymentsMode={store.paymentsMode} />
          </span>
          {level === "strong" ? <span className="max-w-64 text-xs font-medium text-warning">{STRONG_TEST_WARNING}</span> : null}
        </span>
      );
    },
  },
  { key: "created", header: "Criada em", hideOnMobile: true, cell: (store) => formatDate(store.createdAt) },
];

export default async function StoresPage() {
  const session = await getSession();
  const storeList = await stores.list(session.tenant.tenantId);

  return (
    <>
      <PageHeader title="Lojas" description="Cada loja tem seu catálogo publicado, domínios e credenciais de pagamento." />
      <div className="space-y-6">
        <Card>
          <DataTable
            caption="Lojas"
            columns={columns}
            rows={storeList}
            rowKey={(store) => store.id}
            empty={<EmptyState icon={<StoreIcon aria-hidden="true" />} title="Nenhuma loja ainda" description="Crie sua primeira loja para publicar produtos e receber pedidos." />}
          />
        </Card>
        {session.can("stores:manage") ? <CreateStoreForm /> : null}
      </div>
    </>
  );
}
