import type { Metadata } from "next";
import Link from "next/link";
import { ConnectGuideView } from "@/components/ai/connect-guide";
import { NoPermission } from "@/components/layout/no-permission";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { getAiAccess } from "@/lib/api/ai-access-cache";
import { getSession } from "@/lib/auth/session";
import { aiAccessState, MCP_UNAVAILABLE_NOTE } from "@/lib/domain/ai-access";
import { buildConnectGuide } from "@/lib/domain/ai-connect";

export const metadata: Metadata = { title: "Conectar IA" };

export default async function ConnectAiPage() {
  const session = await getSession();
  if (!session.can("ai_access:manage")) {
    return (
      <>
        <PageHeader title="Conectar IA" />
        <NoPermission message="Somente o proprietário da empresa vê o endereço de conexão da IA. Se o acesso por IA estiver ligado, peça o endereço e o passo a passo ao proprietário." />
      </>
    );
  }

  const access = await getAiAccess(session.tenant.tenantId);
  const state = aiAccessState(access);

  return (
    <>
      <PageHeader
        title="Conectar IA"
        description="Conecte o Claude, o Cursor ou o VS Code a esta empresa. Você entra com a sua conta do Ponteguai e a IA age com a sua função."
        back={{ href: "/settings/ai-access", label: "Acesso por IA" }}
      />

      {state === "unavailable" || !access.mcp.url ? (
        <Alert tone="info" title="Não disponível neste ambiente">
          {MCP_UNAVAILABLE_NOTE}
        </Alert>
      ) : (
        <div className="space-y-6">
          {state === "off" ? (
            <Alert tone="warning" title="O acesso por IA está desligado">
              Enquanto estiver desligado, os assistentes conectam mas não conseguem acessar os dados da empresa. Ligue em{" "}
              <Link href="/settings/ai-access" className="font-medium underline">
                Acesso por IA
              </Link>
              .
            </Alert>
          ) : null}
          <ConnectGuideView guide={buildConnectGuide(access.mcp.url)} />
        </div>
      )}
    </>
  );
}
