import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, PackageSearch } from "lucide-react";
import { StorePublicationRow } from "@/components/products/store-publication-row";
import { BannersForm } from "@/components/stores/banners-form";
import { DomainsPanel } from "@/components/stores/domains-panel";
import { ExternalFrontendForm } from "@/components/stores/external-frontend-form";
import { PaymentsPanel } from "@/components/stores/payments-panel";
import { PublishExistingForm } from "@/components/stores/publish-existing-form";
import { StoreSettingsForm } from "@/components/stores/store-settings-form";
import { StoreTestBanner, TestModeBadge } from "@/components/stores/test-mode-banner";
import { StatusBadge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { CurrentDesign } from "@/components/appearance/current-design";
import { CustomFrontendCard } from "@/components/appearance/custom-frontend-card";
import { ManualDesign } from "@/components/appearance/manual-design";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { isApiError } from "@/lib/api/errors";
import { orNotFound } from "@/lib/api/load";
import { agents, channels } from "@/lib/api/assistant";
import { contactPhoneSuggestions } from "@/lib/domain/assistant";
import { products } from "@/lib/api/products";
import { stores } from "@/lib/api/stores";
import { theme as themeApi } from "@/lib/api/theme";
import type { CredentialStatus, Store } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";
import { firstParam, type SearchParams } from "@/lib/domain/pagination";
import { mcpBaseFromEnv, storeMcpUrl } from "@/lib/domain/frontend-prompt";
import { platformAddressLabel, previewBaseUrl, trackingUrlConfigFromEnv, withPreviewToken } from "@/lib/domain/urls";
import { storeTestWarning } from "@/lib/domain/test-mode";
import { uploadsConfigFromEnv } from "@/lib/domain/uploads";

export const metadata: Metadata = { title: "Loja" };

const TABS = ["settings", "appearance", "products", "payments"] as const;
type Tab = (typeof TABS)[number];

export default async function StorePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const { id } = await params;
  const rawTab = firstParam((await searchParams).tab);
  const tab: Tab = TABS.find((candidate) => candidate === rawTab) ?? "settings";

  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  const store = await orNotFound(stores.get(tenantId, id));
  const canManagePayments = session.can("payments:manage");

  // Active store in test mode: is it reachable by buyers? A verified custom domain or the platform address (when configured) says so.
  // If the domains cannot be read the warning stays on (a missing warning would be the costly mistake).
  const testLevel = await storeTestLevel(store, tenantId);

  const tabs: TabItem[] = [
    { key: "settings", label: "Configurações", href: `/stores/${store.id}` },
    { key: "appearance", label: "Aparência", href: `/stores/${store.id}?tab=appearance` },
    { key: "products", label: "Produtos publicados", href: `/stores/${store.id}?tab=products` },
    ...(canManagePayments ? [{ key: "payments", label: "Pagamentos", href: `/stores/${store.id}?tab=payments` }] : []),
  ];

  return (
    <>
      <PageHeader
        title={store.name}
        back={{ href: "/stores", label: "Lojas" }}
        description={platformAddressLabel(store.slug, trackingUrlConfigFromEnv()) ?? `/${store.slug}`}
        meta={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="store" status={store.status} />
            <TestModeBadge paymentsMode={store.paymentsMode} />
          </span>
        }
        actions={
          session.can("orders:write") ? (
            <Link href={`/orders/new?storeId=${store.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Novo pedido nesta loja <ExternalLink aria-hidden="true" className="size-3.5" />
            </Link>
          ) : null
        }
      />
      {testLevel !== "none" ? <StoreTestBanner level={testLevel} paymentsHref={canManagePayments ? `/stores/${store.id}?tab=payments` : undefined} /> : null}
      <TabNav label="Seções da loja" items={tabs} active={tab === "payments" && !canManagePayments ? "settings" : tab} />

      {tab === "settings" ? <Settings store={store} tenantId={tenantId} readOnly={!session.can("stores:manage")} /> : null}
      {tab === "products" ? <PublishedProducts storeId={store.id} tenantId={tenantId} canWrite={session.can("catalog:write")} /> : null}
      {tab === "appearance" ? <Appearance store={store} tenantId={tenantId} canManage={session.can("stores:manage")} /> : null}
      {tab === "payments" ? (
        session.can("payments:manage") ? (
          <Payments storeId={store.id} tenantId={tenantId} />
        ) : (
          <Card>
            <EmptyState title="Acesso restrito" description="Somente quem gerencia pagamentos pode ver esta seção." />
          </Card>
        )
      ) : null}
    </>
  );
}

async function Settings({ store, tenantId, readOnly }: { store: Store; tenantId: string; readOnly: boolean }) {
  // The connected numbers are only a convenience for the contact phone: a failure to read them never blocks the form
  const [channelResult, agentList] = await Promise.all([
    readOnly ? [] : channels.list(tenantId).catch(() => null),
    readOnly ? [] : agents.list(tenantId).catch(() => []),
  ]);
  const channelList = channelResult ?? [];
  // Without the list (read-only user or a failed read) no warning is shown: it would be misleading
  const hasConnectedChannel = readOnly || channelResult === null || channelList.some((channel) => channel.storeId === store.id && channel.status === "connected");
  return (
    <StoreSettingsForm
      key={JSON.stringify(store)}
      store={store}
      readOnly={readOnly}
      uploads={uploadsConfigFromEnv()}
      phoneSuggestions={contactPhoneSuggestions(store.id, channelList, agentList)}
      hasConnectedChannel={hasConnectedChannel}
    />
  );
}

async function storeTestLevel(store: Store, tenantId: string): Promise<"none" | "test" | "strong"> {
  const publicAddressConfigured = platformAddressLabel(store.slug, trackingUrlConfigFromEnv()) !== null;
  if (store.paymentsMode !== "test") return "none";
  const hasActiveCustomDomain =
    store.status === "active" && !publicAddressConfigured
      ? await stores.listDomains(tenantId, store.id).then(
          (domains) => domains.some((domain) => domain.status === "active"),
          () => true,
        )
      : false;
  return storeTestWarning({ paymentsMode: store.paymentsMode, status: store.status, hasActiveCustomDomain, publicAddressConfigured });
}

async function Appearance({ store, tenantId, canManage }: { store: Store; tenantId: string; canManage: boolean }) {
  const domains = await stores.listDomains(tenantId, store.id);
  const customFrontend = <CustomFrontendCard slug={store.slug} storeName={store.name} mcpUrl={storeMcpUrl(mcpBaseFromEnv(), store.slug)} externalFrontendUrl={store.externalFrontendUrl} />;
  const externalFrontend = <ExternalFrontendForm store={store} readOnly={!canManage} domains={domains.map((domain) => domain.hostname)} />;
  // Part of the public profile (the platform storefront and any external frontend read it); the form is rebuilt when the saved list changes
  const banners = <BannersForm key={JSON.stringify(store.banners)} store={store} readOnly={!canManage} uploads={uploadsConfigFromEnv()} />;

  // A store with an external frontend is not displayed by the platform (and has no custom domain): its design, preview and editor have nothing to show
  if (store.externalFrontendUrl) {
    return (
      <div className="space-y-6">
        {customFrontend}
        {banners}
        {externalFrontend}
      </div>
    );
  }

  const themeData = await themeApi.get(tenantId, store.id);
  const customDomain = domains.find((domain) => domain.status === "active")?.hostname ?? null;
  const base = previewBaseUrl({ storeSlug: store.slug, customDomain }, trackingUrlConfigFromEnv());

  // The saved design is previewed through a signed token of that theme; without one (or without permission to sign) the plain address shows it
  let previewUrl = base;
  if (base && themeData.theme && canManage) {
    try {
      previewUrl = withPreviewToken(base, (await themeApi.preview(tenantId, store.id, themeData.theme)).token);
    } catch {
      previewUrl = base;
    }
  }

  return (
    <div className="space-y-6">
      <CurrentDesign key={previewUrl ?? "none"} storeId={store.id} theme={themeData.theme} configured={base !== null} previewUrl={previewUrl} canManage={canManage} />
      {banners}
      <details open={domains.length > 0} className="rounded-lg border border-border bg-card">
        <summary className="cursor-pointer px-5 py-4 text-base font-semibold">Domínio próprio{domains.length > 0 ? ` (${domains.length})` : ""}</summary>
        <div className="px-5 pb-5">
          <DomainsPanel storeId={store.id} domains={domains} canManage={canManage} platformAddress={platformAddressLabel(store.slug, trackingUrlConfigFromEnv())} />
        </div>
      </details>
      {canManage ? (
        <ManualDesign storeId={store.id} savedTheme={themeData.theme} brandColor={store.primaryColor} storefrontBase={base} />
      ) : (
        <Alert tone="info">Somente proprietários e administradores podem alterar o design da loja.</Alert>
      )}
      {customFrontend}
      {externalFrontend}
    </div>
  );
}

async function PublishedProducts({ storeId, tenantId, canWrite }: { storeId: string; tenantId: string; canWrite: boolean }) {
  const [published, catalogPage] = await Promise.all([stores.listProducts(tenantId, storeId), products.list(tenantId, { active: true, limit: 100 })]);
  const catalog = catalogPage.items;
  const publishedIds = new Set(published.map((entry) => entry.productId));
  const options = catalog.filter((product) => !publishedIds.has(product.id)).map((product) => ({ id: product.id, label: `${product.name} (${product.sku})` }));
  const ordered = [...published].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "pt-BR"));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="sm:flex-col sm:items-start">
          <CardTitle>Produtos publicados</CardTitle>
          <CardDescription>Controle visibilidade, preço específico da loja e posição na vitrine. A lista de produtos fica em Produtos.</CardDescription>
        </CardHeader>
        <CardContent>
          {ordered.length === 0 ? (
            <EmptyState icon={<PackageSearch aria-hidden="true" />} title="Nenhum produto publicado" description="Publique produtos do catálogo para que apareçam nesta loja." />
          ) : (
            <ul className="space-y-3">
              {ordered.map((entry) => (
                <StorePublicationRow
                  key={`${entry.productId}-${entry.position}-${entry.visible}-${entry.priceCents}`}
                  storeId={storeId}
                  storeName=""
                  heading={entry.name}
                  productId={entry.productId}
                  entry={entry}
                  canWrite={canWrite}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      {canWrite ? (
        <Card>
          <CardContent className="pt-4">
            <PublishExistingForm storeId={storeId} options={options} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

async function Payments({ storeId, tenantId }: { storeId: string; tenantId: string }) {
  let status: CredentialStatus | null = null;
  try {
    status = await stores.getPaymentCredentials(tenantId, storeId);
  } catch (error) {
    if (!isApiError(error) || error.status !== 403) throw error;
  }
  return <PaymentsPanel storeId={storeId} status={status} canManage />;
}
