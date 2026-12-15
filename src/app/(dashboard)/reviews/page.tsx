import type { Metadata } from "next";
import Link from "next/link";
import { Star } from "lucide-react";
import { SearchForm } from "@/components/forms/search-form";
import { ReviewList } from "@/components/reviews/review-list";
import { ReviewSummaryCard } from "@/components/reviews/review-summary-card";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { reviews } from "@/lib/api/reviews";
import { stores } from "@/lib/api/stores";
import { getSession } from "@/lib/auth/session";
import { uuidOrUndefined } from "@/lib/domain/ids";
import { buildPageInfo, firstParam, pageRequest, type SearchParams } from "@/lib/domain/pagination";

export const metadata: Metadata = { title: "Avaliações" };

const RATINGS = [5, 4, 3, 2, 1] as const;

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  const storeId = uuidOrUndefined(firstParam(params.storeId));
  const rating = RATINGS.find((value) => String(value) === firstParam(params.rating));
  const request = pageRequest(params.page, params.pageSize);

  const [page, summary, storeList] = await Promise.all([
    reviews.list(tenantId, { storeId, rating, limit: request.fetchLimit, offset: request.offset }),
    reviews.summary(tenantId, storeId),
    stores.list(tenantId),
  ]);
  const { rows: visible, info } = buildPageInfo(request, page);
  const filtered = Boolean(storeId || rating);

  return (
    <>
      <PageHeader title="Avaliações" description="O que os clientes disseram dos pedidos entregues. A loja pede a avaliação por e-mail e WhatsApp depois da entrega; as mensagens são ligadas nas configurações de cada loja." />

      <Card>
        <ReviewSummaryCard summary={summary} />
        <SearchForm
          action="/reviews"
          label="Filtrar avaliações"
          submitLabel="Filtrar"
          pendingLabel="Filtrando…"
          className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-[12rem_12rem_auto]"
          extra={
            filtered ? (
              <Link href="/reviews" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            ) : null
          }
        >
          <div>
            <label htmlFor="storeId" className="sr-only">
              Loja
            </label>
            <Select id="storeId" name="storeId" defaultValue={storeId ?? ""}>
              <option value="">Todas as lojas</option>
              {storeList.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="rating" className="sr-only">
              Estrelas
            </label>
            <Select id="rating" name="rating" defaultValue={rating ? String(rating) : ""}>
              <option value="">Todas as notas</option>
              {RATINGS.map((value) => (
                <option key={value} value={value}>
                  {value} {value === 1 ? "estrela" : "estrelas"}
                </option>
              ))}
            </Select>
          </div>
        </SearchForm>

        {visible.length === 0 ? (
          <EmptyState
            icon={<Star aria-hidden="true" />}
            title={filtered ? "Nenhuma avaliação encontrada" : "Nenhuma avaliação ainda"}
            description={filtered ? "Ajuste os filtros para ver outras avaliações." : "Quando um pedido for entregue, o cliente recebe um pedido de avaliação e a resposta aparece aqui."}
          />
        ) : (
          <ReviewList reviews={visible} />
        )}
        <Pagination basePath="/reviews" searchParams={params} info={info} />
      </Card>
    </>
  );
}
