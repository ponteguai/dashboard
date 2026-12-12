"use client";

import { useState, useSyncExternalStore } from "react";
import { Globe, RefreshCw, Trash2 } from "lucide-react";
import { addDomainAction, removeDomainAction, verifyDomainAction } from "@/app/(dashboard)/stores/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { useRunAction } from "@/hooks/use-run-action";
import type { StoreDomain } from "@/lib/api/types";
import { DOMAIN_KIND_HELP, PENDING_HINTS, isPendingForLong, statusReasonText } from "@/lib/domain/custom-domains";
import { formatDateTime } from "@/lib/format/date";
import { addDomainSchema } from "@/lib/schemas/stores";
import { DnsRecords } from "./dns-instructions";

const MAX_DOMAINS = 5;

const subscribeNever = () => () => {};
/** Current time in whole minutes, only after hydration (0 on the server), so rendering stays deterministic. */
function useClientNow(): number {
  return useSyncExternalStore(subscribeNever, () => Math.floor(Date.now() / 60_000) * 60_000, () => 0);
}

function DomainItem({ storeId, domain, canManage, nowMs }: { storeId: string; domain: StoreDomain; canManage: boolean; nowMs: number }) {
  const { run, pending } = useRunAction();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // The remove dialog stays open while its action runs, so a pending action outside it is the verification
  const verifying = pending && !confirmOpen;
  const reason = statusReasonText(domain.statusReason, domain.hostname);
  const hasInstructions = domain.dnsInstructions.length > 0;


  return (
    <li className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Globe aria-hidden="true" className="size-4 text-muted-foreground" />
          <span className="font-medium">{domain.hostname}</span>
          <StatusBadge kind="domain" status={domain.status} />
        </div>
        {canManage ? (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={pending} aria-busy={verifying} onClick={() => run(() => verifyDomainAction(storeId, domain.id))}>
              <RefreshCw aria-hidden="true" className={verifying ? "animate-spin" : undefined} />
              {verifying ? "Verificando…" : "Verificar"}
            </Button>
            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={pending} onClick={() => setConfirmOpen(true)}>
              <Trash2 aria-hidden="true" />
              Remover
            </Button>
          </div>
        ) : null}
      </div>

      {domain.status === "failed" ? (
        <Alert tone="danger" title="O domínio foi recusado">
          <p>{reason ?? domain.statusReason ?? "O provedor de domínios não aceitou este endereço."}</p>
          <p>Não há registros DNS para configurar. Confira o nome, remova o domínio e adicione outro, ou clique em “Verificar” para tentar de novo. Se continuar, fale com o suporte.</p>
        </Alert>
      ) : null}

      {domain.status === "pending" ? (
        <div className="space-y-3">
          {domain.statusReason ? (
            <Alert tone="info" title="Ainda não está ativo">
              <p>{reason ?? domain.statusReason}</p>
            </Alert>
          ) : null}

          {hasInstructions ? (
            <ol className="list-decimal space-y-3 pl-5 text-sm marker:font-medium">
              <li className="space-y-3 pl-1">
                <p>No painel do seu provedor de DNS (onde o domínio foi registrado ou é gerenciado), crie estes registros. Copie o nome e o valor exatamente como aparecem:</p>
                <DnsRecords domain={domain} />
              </li>
              <li className="pl-1">Aguarde a propagação do DNS: costuma levar de alguns minutos a algumas horas.</li>
              <li className="pl-1">Clique em “Verificar”. Quando o domínio ficar ativo, a loja passa a responder nele e o certificado HTTPS é emitido automaticamente.</li>
            </ol>
          ) : (
            <p className="text-sm">Ainda não há registros DNS para mostrar. Clique em “Verificar” para a plataforma consultá-los; os registros aparecem aqui.</p>
          )}

          {isPendingForLong(domain, nowMs) ? (
            <Alert tone="warning" title="Está pendente há mais de 1 hora">
              <p>Isso costuma ser um destes motivos:</p>
              <ul className="list-disc space-y-1 pl-4">
                {PENDING_HINTS.map((hint) => (
                  <li key={hint}>{hint}</li>
                ))}
              </ul>
            </Alert>
          ) : null}
        </div>
      ) : null}

      {domain.status === "active" ? (
        <>
          <p className="text-sm text-muted-foreground">
            Ativo{domain.verifiedAt ? ` desde ${formatDateTime(domain.verifiedAt)}` : ""}. A loja responde neste endereço. Mantenha os registros DNS para continuar funcionando.
          </p>
          {hasInstructions ? (
            <details>
              <summary className="cursor-pointer text-sm text-primary">Ver registros DNS</summary>
              <div className="mt-2">
                <DnsRecords domain={domain} />
              </div>
            </details>
          ) : null}
        </>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Remover ${domain.hostname}?`}
        description="A loja deixa de responder neste endereço. Os registros DNS no seu provedor não são alterados: apague-os por lá se não forem mais usados."
        confirmLabel="Remover domínio"
        destructive
        pending={pending}
        onConfirm={() => run(() => removeDomainAction(storeId, domain.id), { onSuccess: () => setConfirmOpen(false) })}
      />
    </li>
  );
}


const validate = validateWith(addDomainSchema);

export function DomainsPanel({
  storeId,
  domains,
  canManage,
  platformAddress = null,
  externalFrontend = null,
}: {
  storeId: string;
  domains: StoreDomain[];
  canManage: boolean;
  platformAddress?: string | null;
  /** The store's own frontend (its main address): the store has no custom domain and the platform does not serve it. */
  externalFrontend?: string | null;
}) {
  const action = useFormAction(addDomainAction, { resetOnSuccess: true });
  const form = useClientValidation(action, validate);
  const hostError = form.fieldError("hostname");
  const nowMs = useClientNow();

  if (externalFrontend && domains.length === 0) {
    return (
      <Card>
        <CardHeader className="sm:flex-col sm:items-start">
          <CardTitle>Domínios personalizados</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert tone="info" title="Esta loja usa um front externo">
            A loja é servida em <strong>{externalFrontend}</strong> e a plataforma não a exibe. Por isso ela não pode ter domínio personalizado aqui. Para usar um domínio personalizado, esvazie o “Endereço da loja (front externo)” nas configurações da loja.
          </Alert>
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="sm:flex-col sm:items-start">
          <CardTitle>Domínios personalizados</CardTitle>
          <CardDescription>
            Sirva a loja no seu próprio endereço (até {MAX_DOMAINS}). Depois de adicionar, crie no seu provedor de DNS os registros mostrados aqui e clique em “Verificar”.
            {platformAddress ? ` A loja continua disponível em ${platformAddress}.` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {domains.length === 0 ? (
            <EmptyState
              icon={<Globe aria-hidden="true" />}
              title="Nenhum domínio configurado"
              description={platformAddress ? `A loja continua disponível em ${platformAddress}.` : "A loja continua disponível no endereço da plataforma."}
            />
          ) : (
            <ul className="space-y-3">
              {domains.map((domain) => (
                <DomainItem key={`${domain.id}-${domain.updatedAt}`} storeId={storeId} domain={domain} canManage={canManage} nowMs={nowMs} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {canManage ? (
        <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate>
          <Card>
            <CardHeader>
              <CardTitle>Adicionar domínio</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <input type="hidden" name="storeId" value={storeId} />
              <FormField label="Domínio" htmlFor="hostname" error={hostError} hint="Só o domínio, sem https:// nem caminho. Ex.: www.exemplo.com.br" required>
                <Input {...fieldAria("hostname", { hint: true, error: hostError })} name="hostname" placeholder="www.exemplo.com.br" autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={domains.length >= MAX_DOMAINS || action.pending} />
              </FormField>
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                <li>{DOMAIN_KIND_HELP.subdomain}</li>
                <li>{DOMAIN_KIND_HELP.apex}</li>
                <li>A propagação do DNS leva de alguns minutos a algumas horas; o certificado HTTPS é emitido automaticamente depois que o domínio ficar ativo.</li>
              </ul>
              {domains.length >= MAX_DOMAINS ? <p className="text-sm text-warning">Limite de {MAX_DOMAINS} domínios por loja atingido.</p> : null}
              <FormError state={form.state} />
            </CardContent>
            <CardFooter>
              <SubmitButton pending={action.pending} pendingLabel="Adicionando…" disabled={domains.length >= MAX_DOMAINS}>
                Adicionar domínio
              </SubmitButton>
            </CardFooter>
          </Card>
        </form>
      ) : null}
    </div>
  );
}
