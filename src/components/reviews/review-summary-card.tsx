import type { ReviewSummary } from "@/lib/api/types";

/** The average and how many reviews gave each star, as bars. Nothing to show without reviews. */
export function ReviewSummaryCard({ summary }: { summary: ReviewSummary }) {
  const stars = [5, 4, 3, 2, 1] as const;
  return (
    <div className="flex flex-wrap items-center gap-6 border-b border-border p-4">
      <div>
        <p className="text-3xl font-semibold tabular-nums">{summary.average === null ? "—" : summary.average.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</p>
        <p className="text-sm text-muted-foreground">
          {summary.count} {summary.count === 1 ? "avaliação" : "avaliações"}
        </p>
      </div>
      <ul aria-label="Avaliações por número de estrelas" className="min-w-56 flex-1 space-y-1">
        {stars.map((value) => {
          const count = summary.distribution[String(value) as keyof ReviewSummary["distribution"]];
          const share = summary.count === 0 ? 0 : Math.round((count / summary.count) * 100);
          return (
            <li key={value} className="flex items-center gap-2 text-sm">
              <span className="w-16 shrink-0 tabular-nums text-muted-foreground">
                {value} {value === 1 ? "estrela" : "estrelas"}
              </span>
              <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                <span className="block h-full rounded-full bg-amber-400" style={{ width: `${share}%` }} />
              </span>
              <span className="w-8 shrink-0 text-right tabular-nums">{count}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
