import type { MonthBar } from "@/lib/domain/admin";
import { gmvSummary } from "@/lib/domain/admin";
import { formatBRL } from "@/lib/format/money";

/** GMV per month as horizontal bars. Pure HTML/CSS: each row carries its numbers as text, so the chart is fully readable without seeing the bars. */
export function GmvChart({ bars }: { bars: MonthBar[] }) {
  if (bars.length === 0) return <p className="text-sm text-muted-foreground">Sem vendas nos últimos meses.</p>;
  return (
    <figure>
      <figcaption className="sr-only">{gmvSummary(bars)}</figcaption>
      <ul className="space-y-2" aria-label="Vendas por mês (GMV)">
        {bars.map((bar) => (
          <li key={bar.month} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-sm">
            <span className="text-muted-foreground">{bar.label}</span>
            <span aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-secondary">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${bar.percent}%` }} />
            </span>
            <span className="text-right tabular-nums">
              <span className="font-medium">{formatBRL(bar.gmvCents)}</span>
              <span className="ml-2 text-xs text-muted-foreground">
                {bar.orders} {bar.orders === 1 ? "pedido" : "pedidos"}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
