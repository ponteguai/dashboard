"use client";

import { CheckCircle2, KeyRound } from "lucide-react";
import { savePaymentCredentialsAction } from "@/app/(dashboard)/stores/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import type { CredentialStatus } from "@/lib/api/types";
import { credentialModeBadge, KEY_PREFIX_RULE, TEST_MODE_EXPLANATION } from "@/lib/domain/test-mode";
import { formatDateTime } from "@/lib/format/date";
import { paymentCredentialsSchema } from "@/lib/schemas/stores";

function CopyRow({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2">
        <input
          readOnly
          aria-label={label}
          value={value}
          onFocus={(event) => event.currentTarget.select()}
          autoComplete="off"
          className={`h-9 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 font-mono text-xs ${secret ? "border-amber-300" : ""}`}
        />
        <CopyButton value={value} ariaLabel={`Copiar ${label.toLowerCase()}`} size="icon-sm" />
      </div>
    </div>
  );
}

const validate = validateWith(paymentCredentialsSchema);

/** Pagar.me credentials of one store. The secret key is write-only; the webhook password is shown once after saving. */
export function PaymentsPanel({ storeId, status, canManage }: { storeId: string; status: CredentialStatus | null; canManage: boolean }) {
  const action = useFormAction(savePaymentCredentialsAction, { successMessage: "Credenciais salvas.", resetOnSuccess: true });
  const form = useClientValidation(action, validate);
  const webhook = action.state?.ok ? action.state.webhook : null;
  const modeNotice = action.state?.ok ? action.state.modeNotice : null;
  const secretError = form.fieldError("secretKey");
  const publicError = form.fieldError("publicKey");
  const modeBadge = status?.configured ? credentialModeBadge(status.mode) : null;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="sm:flex-col sm:items-start">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Pagar.me</CardTitle>
            {status?.configured ? (
              <Badge tone="success">
                <CheckCircle2 aria-hidden="true" className="size-3" /> Configurado
              </Badge>
            ) : (
              <Badge tone="warning">Não configurado</Badge>
            )}
            {modeBadge ? <Badge tone={modeBadge.tone}>{modeBadge.label}</Badge> : null}
          </div>
          <CardDescription>
            Os pagamentos dos pedidos desta loja caem direto na sua conta Pagar.me: a plataforma usa a sua chave apenas para criar links de pagamento e conferir os pagamentos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {status?.configured && status.mode === "test" ? (
            <Alert tone="warning" title="Esta loja está em modo de teste">
              <p>A chave salva é de teste (sandbox). Enquanto ela estiver ativa:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {TEST_MODE_EXPLANATION.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="mt-1">Para vender de verdade, salve a chave de produção abaixo.</p>
            </Alert>
          ) : null}
          {status?.configured ? (
            <dl className="grid gap-2 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Chave secreta</dt>
                <dd>•••••••• (guardada com segurança, não pode ser exibida)</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Chave pública</dt>
                <dd className="break-all">{status.publicKey ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Usuário do webhook · atualizado em</dt>
                <dd className="break-all">
                  {status.webhookUsername ?? "—"} · {formatDateTime(status.updatedAt)}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-muted-foreground">Informe a chave secreta da sua conta Pagar.me para poder gerar links de pagamento.</p>
          )}
        </CardContent>
      </Card>

      {modeNotice ? (
        <Alert tone={modeNotice.tone} title={modeNotice.title}>
          {modeNotice.text}
        </Alert>
      ) : null}

      {webhook ? (
        <Card className="border-amber-300">
          <CardHeader className="sm:flex-col sm:items-start">
            <CardTitle>Configure o webhook no Pagar.me</CardTitle>
            <CardDescription>Cadastre estes dados na área de webhooks do painel do Pagar.me, usando autenticação básica (Basic auth).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Alert tone="warning" title="A senha só aparece agora">
              Copie e guarde a senha do webhook antes de sair desta tela: ela não pode ser consultada depois. Se perder, salve as credenciais novamente para gerar uma nova.
            </Alert>
            {webhook.webhookUrl ? (
              <CopyRow label="URL do webhook" value={webhook.webhookUrl} />
            ) : (
              <Alert tone="info" title="URL pública da API não configurada">
                A API não informou a URL do webhook (variável PUBLIC_API_URL). Use o endereço público da API seguido de <code>/webhooks/pagarme/{storeId}</code>.
              </Alert>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <CopyRow label="Usuário do webhook" value={webhook.webhookUsername} />
              <CopyRow label="Senha do webhook" value={webhook.webhookPassword} secret />
            </div>
            <p className="text-xs text-muted-foreground">Eventos a enviar: order.paid, order.payment_failed, order.canceled, charge.paid, charge.payment_failed e charge.refunded.</p>
          </CardContent>
        </Card>
      ) : null}

      {canManage ? (
        <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate autoComplete="off">
          <Card>
            <CardHeader>
              <CardTitle>{status?.configured ? "Atualizar credenciais" : "Salvar credenciais"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <input type="hidden" name="storeId" value={storeId} />
              <FormField label="Chave secreta" htmlFor="secretKey" error={secretError} hint="Começa com sk_… Nunca é exibida depois de salva." required>
                <Input {...fieldAria("secretKey", { hint: true, error: secretError })} name="secretKey" type="password" autoComplete="new-password" spellCheck={false} maxLength={200} required />
              </FormField>
              <p className="text-xs text-muted-foreground">{KEY_PREFIX_RULE}</p>
              <FormField label="Chave pública (opcional)" htmlFor="publicKey" error={publicError} hint="Começa com pk_…">
                <Input {...fieldAria("publicKey", { hint: true, error: publicError })} name="publicKey" autoComplete="off" spellCheck={false} maxLength={200} />
              </FormField>
              {status?.configured ? (
                <Alert tone="warning">Salvar novamente gera um novo usuário e senha de webhook: você precisará atualizá-los no Pagar.me.</Alert>
              ) : null}
              <FormError state={form.state} />
            </CardContent>
            <CardFooter>
              <SubmitButton pending={action.pending} pendingLabel="Salvando…">
                <KeyRound aria-hidden="true" />
                Salvar credenciais
              </SubmitButton>
            </CardFooter>
          </Card>
        </form>
      ) : (
        <Alert tone="info">Somente quem gerencia pagamentos pode ver ou alterar as credenciais.</Alert>
      )}
    </div>
  );
}
