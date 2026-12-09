import type { Metadata } from "next";
import Link from "next/link";
import { Plug } from "lucide-react";
import { AiAccessSwitch } from "@/components/ai/ai-access-switch";
import { NoPermission } from "@/components/layout/no-permission";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getAiAccess } from "@/lib/api/ai-access-cache";
import { getSession } from "@/lib/auth/session";
import { AI_ACCESS_NOTES, AI_CAN_DO, AI_CANNOT_DO, aiAccessState, MCP_UNAVAILABLE_NOTE } from "@/lib/domain/ai-access";
import { formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Acesso por IA" };

export default async function AiAccessPage() {
  const session = await getSession();
  if (!session.can("ai_access:manage")) {
    return (
      <>
        <PageHeader title="Acesso por IA" />
        <NoPermission message="Somente o proprietário da empresa vê e altera o acesso por IA." />
      </>
    );
  }

  const access = await getAiAccess(session.tenant.tenantId);
  const state = aiAccessState(access);

  return (
    <>
      <PageHeader
        title="Acesso por IA"
        description="Deixe assistentes de IA (Claude, Cursor, VS Code...) cuidarem da loja por você: cadastrar produtos, atualizar pedidos e envios, e mais."
        meta={state === "unavailable" ? null : <Badge tone={state === "on" ? "success" : "neutral"}>{state === "on" ? "Ligado" : "Desligado"}</Badge>}
        actions={
          state === "on" ? (
            <Link href="/settings/connect-ai" className={buttonVariants({ variant: "default" })}>
              <Plug aria-hidden="true" />
              Conectar IA
            </Link>
          ) : null
        }
      />

      {state === "unavailable" ? (
        <Alert tone="info" title="Não disponível neste ambiente">
          {MCP_UNAVAILABLE_NOTE}
        </Alert>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader className="sm:flex-col sm:items-start">
              <CardTitle>Acesso da empresa {session.tenant.tenantName}</CardTitle>
              <CardDescription>Vale para todas as pessoas da empresa. Fica desligado até o proprietário ligar.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <AiAccessSwitch enabled={access.enabled} />
              {access.updatedAt ? <p className="text-xs text-muted-foreground">Última alteração em {formatDateTime(access.updatedAt)}.</p> : null}
              {state === "on" ? (
                <p className="text-sm">
                  Para conectar um assistente, siga o passo a passo em{" "}
                  <Link href="/settings/connect-ai" className="font-medium text-primary hover:underline">
                    Conectar IA
                  </Link>
                  .
                </p>
              ) : null}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="sm:flex-col sm:items-start">
                <CardTitle>O que a IA pode fazer</CardTitle>
                <CardDescription>Só o que a função de quem entrou já permite no painel.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="list-disc space-y-2 pl-5 text-sm">
                  {AI_CAN_DO.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="sm:flex-col sm:items-start">
                <CardTitle>O que a IA nunca pode fazer</CardTitle>
                <CardDescription>Fica de fora mesmo para o proprietário.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="list-disc space-y-2 pl-5 text-sm">
                  {AI_CANNOT_DO.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>

          <Alert tone="warning" title="Antes de ligar, saiba que">
            <ul className="list-disc space-y-1 pl-5">
              {AI_ACCESS_NOTES.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Alert>
        </div>
      )}
    </>
  );
}
