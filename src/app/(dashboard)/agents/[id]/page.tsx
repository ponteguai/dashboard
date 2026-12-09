import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { AgentForm } from "@/components/whatsapp/agent-form";
import { agents, channels } from "@/lib/api/assistant";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Agente" };

export default async function AgentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  // The API has no "get agent": the list is the source
  const agent = (await agents.list(tenantId)).find((candidate) => candidate.id === id);
  if (!agent) notFound();
  const channelList = await channels.list(tenantId);

  return (
    <>
      <PageHeader
        title={agent.name}
        back={{ href: "/agents", label: "Agentes" }}
        meta={agent.active ? <Badge tone="success">Ativo</Badge> : <Badge>Inativo</Badge>}
      />
      <AgentForm
        key={agent.updatedAt}
        agent={agent}
        channels={channelList.filter((channel) => channel.agentId === agent.id).map(({ id: channelId, name, status }) => ({ id: channelId, name, status }))}
        readOnly={!session.can("channels:manage")}
      />
    </>
  );
}
