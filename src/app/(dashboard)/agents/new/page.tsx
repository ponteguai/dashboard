import type { Metadata } from "next";
import { NoPermission } from "@/components/layout/no-permission";
import { PageHeader } from "@/components/ui/page-header";
import { AgentForm } from "@/components/whatsapp/agent-form";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Novo agente" };

export default async function NewAgentPage() {
  const session = await getSession();
  if (!session.can("channels:manage")) return <NoPermission />;

  return (
    <>
      <PageHeader title="Novo agente" back={{ href: "/agents", label: "Agentes" }} description="Depois de criar, atribua o agente a um canal." />
      <AgentForm />
    </>
  );
}
