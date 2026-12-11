import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "./button";
import { LinkPending } from "./link-pending";
import { buildHref, DEFAULT_PAGE_SIZE, PAGE_SIZES, type PageInfo, type SearchParams } from "@/lib/domain/pagination";
import { cn } from "@/lib/utils";

interface PaginationProps {
  /** Path of the list (`/orders`). */
  basePath: string;
  /** Current search params (search `q`, filters, `pageSize`...), kept in every link. */
  searchParams: SearchParams;
  info: PageInfo;
}

const numberFormat = new Intl.NumberFormat("pt-BR");

/** Text of the range: "Mostrando 26–50 de 137" (or without the total when the API did not send it). */
export function rangeLabel(info: Pick<PageInfo, "from" | "to" | "total" | "hasNext">): string {
  if (info.to === 0) return "Nenhum resultado nesta página";
  const range = info.from === info.to ? numberFormat.format(info.from) : `${numberFormat.format(info.from)}–${numberFormat.format(info.to)}`;
  if (info.total !== null) return `Mostrando ${range} de ${numberFormat.format(info.total)}`;
  return info.hasNext ? `Mostrando ${range} (há mais resultados)` : `Mostrando ${range}`;
}

function Step({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  const className = cn(buttonVariants({ variant: "outline", size: "sm" }), disabled && "pointer-events-none opacity-50");
  // A disabled step is not a link at all: nothing to focus or follow
  if (disabled) {
    return (
      <span aria-disabled="true" className={className}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
      <LinkPending />
    </Link>
  );
}

/** "Mostrando X–Y de N", Anterior/Próxima, "Página P de T" and the page size; all state lives in the URL. */
export function Pagination({ basePath, searchParams, info }: PaginationProps) {
  const emptyList = info.count === 0 && !info.outOfRange;
  if (emptyList) return null;

  const link = (page: number) => buildHref(basePath, searchParams, { page: page <= 1 ? undefined : page });
  const sizeLink = (size: number) => buildHref(basePath, searchParams, { page: undefined, pageSize: size === DEFAULT_PAGE_SIZE ? undefined : size });
  const multiPage = info.hasPrev || info.hasNext;
  const showSizes = info.total === null ? true : info.total > PAGE_SIZES[0];

  return (
    <nav aria-label="Paginação" className="flex flex-col gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-muted-foreground" aria-live="polite">
        {rangeLabel(info)}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {showSizes ? (
          <div className="flex items-center gap-1.5" role="group" aria-label="Itens por página">
            <span className="text-muted-foreground">Por página:</span>
            {PAGE_SIZES.map((size) => (
              <Link
                key={size}
                href={sizeLink(size)}
                aria-current={size === info.pageSize ? "true" : undefined}
                className={cn("rounded-md px-2 py-1 font-medium hover:bg-muted", size === info.pageSize ? "bg-muted text-foreground" : "text-primary")}
              >
                {size}
                <LinkPending />
              </Link>
            ))}
          </div>
        ) : null}
        {info.outOfRange ? (
          <Link href={link(info.totalPages ?? 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Ir para a última página
            <LinkPending />
          </Link>
        ) : null}
        {multiPage ? (
          <div className="flex items-center gap-2">
            <Step href={link(info.page - 1)} disabled={!info.hasPrev}>
              <ChevronLeft aria-hidden="true" />
              Anterior
            </Step>
            <span className="text-muted-foreground" aria-current="page">
              {info.totalPages !== null ? `Página ${info.page} de ${numberFormat.format(info.totalPages)}` : `Página ${info.page}`}
            </span>
            <Step href={link(info.page + 1)} disabled={!info.hasNext}>
              Próxima
              <ChevronRight aria-hidden="true" />
            </Step>
          </div>
        ) : null}
      </div>
    </nav>
  );
}
