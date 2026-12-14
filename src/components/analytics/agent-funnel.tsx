import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AgentFunnel, AgentFunnelCounts } from "@/lib/api/types";
import { formatShare, funnelSteps, stepSummary, type FunnelStep } from "@/lib/domain/analytics";
import { formatBRL } from "@/lib/format/money";

const TABLE_COLUMNS: FunnelStep["key"][] = ["conversations", "answered", "handedOff", "customRequests", "orders", "paidOrders", "revenue"];
const COLUMN_LABELS: Record<FunnelStep["key"], string> = {
  conversations: "Conversas",
  answered: "Respondidas pelo agente",
  handedOff: "Passaram para uma pessoa",
  customRequests: "Pedidos avulsos",
  orders: "Pedidos",
  paidOrders: "Pagos",
  revenue: "Receita",
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function FunnelCard({ title, counts }: { title: string; counts: AgentFunnelCounts }) {
  const steps = funnelSteps(counts);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <span className="text-xs text-muted-foreground">Respostas do agente no período: {counts.aiReplies}</span>
      </CardHeader>
      <CardContent>
        <ul aria-label={`Funil de ${title}`} className="space-y-3">
          {steps.map((step) => (
            <li key={step.key} title={stepSummary(step)} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted-foreground">{step.label}</span>
                <span className="text-right tabular-nums">
                  <span className="font-medium">{step.display}</span>
                  {step.shareOf ? (
                    <span className="ml-2 text-xs text-muted-foreground">
                      {formatShare(step.share)} {step.shareOf}
                    </span>
                  ) : null}
                </span>
              </div>
              {step.bar !== null ? (
                <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-secondary">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${step.bar}%` }} />
                </span>
              ) : null}
              {step.key === "customRequests" && counts.customRequests > 0 ? (
                <p className="text-xs text-muted-foreground">{plural(counts.quotesApproved, "orçamento aprovado", "orçamentos aprovados")}</p>
              ) : null}
              {step.key === "revenue" && counts.refundedCents > 0 ? <p className="text-xs text-muted-foreground">Já descontados {formatBRL(counts.refundedCents)} reembolsados</p> : null}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function FunnelCells({ counts }: { counts: AgentFunnelCounts }) {
  const steps = new Map(funnelSteps(counts).map((step) => [step.key, step]));
  return (
    <>
      {TABLE_COLUMNS.map((key) => {
        const step = steps.get(key)!;
        return (
          <TableCell key={key} className="text-right tabular-nums">
            <span className="font-medium">{step.display}</span>
            {step.shareOf ? <span className="block text-xs text-muted-foreground">{formatShare(step.share)}</span> : null}
          </TableCell>
        );
      })}
      <TableCell className="text-right tabular-nums">{counts.aiReplies}</TableCell>
    </>
  );
}

/** The funnel per agent as bars (each step also written out) and as a comparison table with a total row. Plain HTML/CSS. */
export function AgentFunnelView({ funnel }: { funnel: AgentFunnel }) {
  return (
    <div className="space-y-6">
      <section aria-labelledby="funnel-by-agent" className="space-y-3">
        <h2 id="funnel-by-agent" className="text-base font-semibold">
          Funil por agente
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {funnel.agents.map((agent) => (
            <FunnelCard key={agent.agentId ?? "none"} title={agent.name} counts={agent} />
          ))}
          {funnel.agents.length > 1 ? <FunnelCard title="Total" counts={funnel.total} /> : null}
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Comparativo</CardTitle>
          <span className="text-xs text-muted-foreground">Percentuais: respondidas, passaram para uma pessoa, pedidos avulsos e pedidos sobre as conversas; pagos sobre os pedidos.</span>
        </CardHeader>
        <Table>
          <caption className="sr-only">Funil de conversas, pedidos e pagamentos por agente</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Agente</TableHead>
              {TABLE_COLUMNS.map((key) => (
                <TableHead key={key} className="text-right">
                  {COLUMN_LABELS[key]}
                </TableHead>
              ))}
              <TableHead className="text-right">Respostas do agente</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {funnel.agents.map((agent) => (
              <TableRow key={agent.agentId ?? "none"}>
                <th scope="row" className="px-4 py-3 text-left font-medium">
                  {agent.name}
                </th>
                <FunnelCells counts={agent} />
              </TableRow>
            ))}
          </TableBody>
          <tfoot className="border-t border-border bg-secondary/60 font-semibold">
            <TableRow>
              <th scope="row" className="px-4 py-3 text-left">
                Total
              </th>
              <FunnelCells counts={funnel.total} />
            </TableRow>
          </tfoot>
        </Table>
      </Card>
    </div>
  );
}
