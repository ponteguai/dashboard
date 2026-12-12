import type { Metadata } from "next";
import Link from "next/link";
import { Search, SearchX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FilterSubmitButton } from "@/components/layout/filter-submit-button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { admin } from "@/lib/api/admin";
import type { AdminSearchResult } from "@/lib/api/types";
import { tenantStatusMeta } from "@/lib/domain/admin";
import { ADMIN_SEARCH_MAX, ADMIN_SEARCH_MIN, groupAdminSearch, parseAdminSearch, searchDetailLabel, searchFieldLabel } from "@/lib/domain/admin-search";
import type { SearchParams } from "@/lib/domain/pagination";

export const metadata: Metadata = { title: "Busca" };

function ResultRow({ result }: { result: AdminSearchResult }) {
  const status = tenantStatusMeta(result.tenant.status);
  const detail = searchDetailLabel(result);
  const context = [
    result.kind !== "tenant" ? `Empresa ${result.tenant.name}` : null,
    result.store && result.kind !== "store" ? `Loja ${result.store.name}` : null,
    result.store ? `/${result.store.slug}` : null,
    detail,
  ].filter((part): part is string => Boolean(part));
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0 space-y-1">
        <Link href={`/admin/tenants/${result.tenant.id}`} className="block break-all font-medium text-primary hover:underline">
          {result.label}
        </Link>
        {context.length > 0 ? <p className="break-words text-sm text-muted-foreground">{context.join(" · ")}</p> : null}
        <p className="text-xs text-muted-foreground">
          {searchFieldLabel(result.matched.field)}: <span className="break-all text-foreground">{result.matched.value}</span>
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-1.5">
        {result.matched.exact ? <Badge tone="info">Exato</Badge> : null}
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
    </li>
  );
}

export default async function AdminSearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const input = parseAdminSearch(params.q);
  const response = input.state === "ok" ? await admin.search(input.q) : null;
  const groups = response ? groupAdminSearch(response.results) : [];

  return (
    <>
      <PageHeader
        title="Busca"
        description="Quem é o dono de uma loja, domínio ou e-mail: procure pelo nome da empresa ou da loja, slug (atual ou antigo), domínio próprio, origem permitida, e-mail ou nome de membro, ou cole o ID de uma empresa, loja ou pedido."
      />
      <Card className="mb-6">
        <form method="get" action="/admin/search" role="search" aria-label="Buscar na plataforma" className="flex flex-col gap-3 p-4 sm:flex-row">
          <label htmlFor="q" className="sr-only">
            Buscar
          </label>
          <Input
            id="q"
            name="q"
            type="search"
            defaultValue={input.q}
            placeholder="ex.: teste, casadelraro.vercel.app, maria@exemplo.com"
            minLength={ADMIN_SEARCH_MIN}
            maxLength={ADMIN_SEARCH_MAX}
            required
          />
          <FilterSubmitButton>
            <Search aria-hidden="true" />
            Buscar
          </FilterSubmitButton>
        </form>
      </Card>

      {input.state === "empty" ? (
        <Card>
          <EmptyState icon={<Search aria-hidden="true" />} title="Digite o que procurar" description="Pode ser só uma parte do nome, do slug, do domínio ou do e-mail. As correspondências exatas aparecem primeiro." />
        </Card>
      ) : input.state === "too_short" ? (
        <Card>
          <EmptyState icon={<Search aria-hidden="true" />} title={`Digite pelo menos ${ADMIN_SEARCH_MIN} caracteres`} />
        </Card>
      ) : groups.length === 0 ? (
        <Card>
          <EmptyState icon={<SearchX aria-hidden="true" />} title={`Nada encontrado para “${input.q}”`} description="Confira a grafia ou tente só uma parte (por exemplo, o começo do slug ou do domínio)." />
        </Card>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <Card key={group.kind}>
              <CardHeader>
                <CardTitle>
                  {group.label} <span className="text-sm font-normal text-muted-foreground">({group.results.length})</span>
                </CardTitle>
              </CardHeader>
              <ul className="divide-y divide-border border-t border-border">
                {group.results.map((result, index) => (
                  <ResultRow key={`${result.tenant.id}:${result.label}:${index}`} result={result} />
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
