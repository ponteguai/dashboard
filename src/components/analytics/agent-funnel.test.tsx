import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentFunnelView } from "@/components/analytics/agent-funnel";
import type { AgentFunnel, AgentFunnelCounts } from "@/lib/api/types";

const counts = (overrides: Partial<AgentFunnelCounts>): AgentFunnelCounts => ({
  conversations: 0,
  answered: 0,
  handedOff: 0,
  customRequests: 0,
  quotesApproved: 0,
  orders: 0,
  paidOrders: 0,
  revenueCents: 0,
  refundedCents: 0,
  aiReplies: 0,
  ...overrides,
});

const ana = counts({ conversations: 40, answered: 30, handedOff: 10, customRequests: 4, quotesApproved: 1, orders: 8, paidOrders: 6, revenueCents: 123_456, refundedCents: 5_000, aiReplies: 90 });
const none = counts({ conversations: 10, answered: 0, handedOff: 5 });

const funnel: AgentFunnel = {
  from: "2026-12-01",
  to: "2026-12-07",
  agents: [
    { agentId: "11111111-1111-4111-8111-111111111111", name: "Ana", ...ana },
    { agentId: null, name: "Sem agente", ...none },
  ],
  total: counts({ conversations: 50, answered: 30, handedOff: 15, customRequests: 4, quotesApproved: 1, orders: 8, paidOrders: 6, revenueCents: 123_456, refundedCents: 5_000, aiReplies: 90 }),
};

const html = (value: AgentFunnel) => renderToStaticMarkup(<AgentFunnelView funnel={value} />);

describe("AgentFunnelView", () => {
  it("writes every step of every agent with its conversion, so the bars are not the only carrier", () => {
    const out = html(funnel);
    expect(out).toContain('aria-label="Funil de Ana"');
    expect(out).toContain('aria-label="Funil de Sem agente"');
    expect(out).toContain("Respondidas pelo agente");
    expect(out).toContain("Passaram para uma pessoa");
    expect(out).toContain("75% das conversas");
    expect(out).toContain("75% dos pedidos");
    expect(out).toContain("R$ 1.234,56");
    expect(out).toContain("1 orçamento aprovado");
    expect(out).toContain("R$ 50,00 reembolsados");
    expect(out).toContain("Respostas do agente no período: 90");
    expect(out).toContain('style="width:75%"');
  });

  it("has a comparison table with row headers and a total row", () => {
    const out = html(funnel);
    expect(out).toContain("<caption");
    expect(out).toMatch(/<th scope="row"[^>]*>Ana<\/th>/);
    expect(out).toMatch(/<tfoot[\s\S]*<th scope="row"[^>]*>Total<\/th>[\s\S]*50/);
  });

  it("shows a total card only when there is more than one agent", () => {
    expect(html(funnel)).toContain('aria-label="Funil de Total"');
    expect(html({ ...funnel, agents: [funnel.agents[0]!], total: funnel.total })).not.toContain('aria-label="Funil de Total"');
  });

  it("shows a dash instead of a percentage when there is nothing to compare with", () => {
    const out = html({ from: funnel.from, to: funnel.to, agents: [{ agentId: null, name: "Sem agente", ...counts({ aiReplies: 2 }) }], total: counts({ aiReplies: 2 }) });
    expect(out).toContain("— das conversas");
    expect(out).not.toContain("NaN");
  });
});
