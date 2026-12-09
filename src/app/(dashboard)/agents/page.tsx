import type { Metadata } from "next";
import Link from "next/link";
import { Bot, Plus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { agents, channels } from "@/lib/api/assistant";
import { getSession } from "@/lib/auth/session";
import { toolsSummary } from "@/lib/domain/assistant";

export const metadata: Metadata = { title: "Agentes" };

export default async function AgentsPage() {
  const session = await getSession();
  const tenantId = session.tenant.tenantId;
  const [agentList, channelList] = await Promise.all([agents.list(tenantId), channels.list(tenantId)]);
  const canManage = session.can("channels:manage");

  return (
    <>
      <PageHeader
        title="Agentes"
        description="Assistentes de IA que atendem e vendem pelo WhatsApp."
        actions={
          canManage ? (
            <Link href="/agents/new" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              Novo agente
            </Link>
          ) : null
        }
      />
      {!canManage ? <Alert tone="info" className="mb-4">Somente proprietários e administradores criam ou alteram agentes.</Alert> : null}
      {agentList.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Bot aria-hidden="true" />}
            title="Nenhum agente criado"
            description="Crie um agente, escreva as instruções da sua loja e atribua a um canal de WhatsApp."
            action={
              canManage ? (
                <Link href="/agents/new" className={buttonVariants()}>
                  Novo agente
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {agentList.map((agent) => {
            const used = channelList.filter((channel) => channel.agentId === agent.id);
            return (
              <li key={agent.id}>
                <Card className="h-full space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <Link href={`/agents/${agent.id}`} className="min-w-0 truncate text-base font-semibold text-primary hover:underline">
                      {agent.name}
                    </Link>
                    {agent.active ? <Badge tone="success">Ativo</Badge> : <Badge>Inativo</Badge>}
                  </div>
                  <p className="line-clamp-3 text-sm text-muted-foreground">{agent.systemPrompt.trim() || "Sem instruções da loja: só as regras da plataforma."}</p>
                  <dl className="space-y-1 text-xs text-muted-foreground">
                    <div>
                      <dt className="inline font-medium text-foreground">Ferramentas: </dt>
                      <dd className="inline">{toolsSummary(agent.enabledTools)}</dd>
                    </div>
                    <div>
                      <dt className="inline font-medium text-foreground">Modelo: </dt>
                      <dd className="inline">{agent.model ?? "padrão da plataforma"}</dd>
                    </div>
                    <div>
                      <dt className="inline font-medium text-foreground">Canais: </dt>
                      <dd className="inline">{used.length === 0 ? "nenhum" : used.map((channel) => channel.name).join(", ")}</dd>
                    </div>
                  </dl>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
