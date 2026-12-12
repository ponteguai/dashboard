"use client";

import { useState } from "react";
import { Gift, XCircle } from "lucide-react";
import { grantPlanAction, revokePlanGrantAction } from "@/app/admin/actions";
import { FormError } from "@/components/forms/form-error";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { useRunAction } from "@/hooks/use-run-action";
import type { AdminPlan, AdminTenantPlanGrants } from "@/lib/api/types";
import { addYears, grantUntilText, PLAN_GRANT_MAX_YEARS, PLAN_GRANT_REASON_MAX, planGrantStatusMeta } from "@/lib/domain/plan-grants";
import { formatDate, formatDateTime } from "@/lib/format/date";

interface PlanGrantCardProps {
  tenantId: string;
  tenantName: string;
  /** null when the API could not answer (e.g. an API version before plan grants). */
  grants: AdminTenantPlanGrants | null;
  /** Active, non-default plans. */
  plans: AdminPlan[];
  /** Today in Brazil (`YYYY-MM-DD`), the earliest end date. */
  today: string;
}

/**
 * "Plano concedido": give the company a plan without Stripe (courtesy, partnership, tests), optionally until a date, see
 * the active grant and the history, and revoke it. The server re-checks the admin gate; this is only the UX.
 */
export function PlanGrantCard({ tenantId, tenantName, grants, plans, today }: PlanGrantCardProps) {
  const form = useFormAction(grantPlanAction, { resetOnSuccess: true });
  const error = form.fieldError;
  const { run, pending: revoking } = useRunAction();
  const [confirmingRevoke, setConfirmingRevoke] = useState(false);
  const active = grants?.active ?? null;

  return (
    <Card className="lg:col-span-2">
      <CardHeader className="sm:flex-col sm:items-start">
        <CardTitle>Plano concedido</CardTitle>
        <CardDescription>
          Dá um plano à empresa sem cobrança no Stripe (cortesia, parceria, testes). Enquanto ativa, a concessão vale no lugar da assinatura e do plano padrão. Sem fatura no Stripe não há taxa sobre o faturamento; uma assinatura existente continua sendo cobrada normalmente.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {grants === null ? (
          <Alert tone="warning">Não foi possível carregar as concessões desta empresa.</Alert>
        ) : active ? (
          <div className="space-y-2 rounded-lg border border-border p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-base font-semibold">
                {active.planName} <span className="font-normal text-muted-foreground">({grantUntilText(active.expiresAt)})</span>
              </p>
              <Button variant="outline" size="sm" onClick={() => setConfirmingRevoke(true)} disabled={revoking}>
                <XCircle aria-hidden="true" />
                Revogar concessão
              </Button>
            </div>
            <p>
              <span className="text-muted-foreground">Motivo: </span>
              {active.reason}
            </p>
            <p className="text-xs text-muted-foreground">
              Concedido em {formatDateTime(active.createdAt)} por {active.grantedBy}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum plano concedido ativo: vale a assinatura da empresa ou o plano padrão.</p>
        )}

        {grants === null ? null : (
          <form onSubmit={form.onSubmit} noValidate className="space-y-4">
            <input type="hidden" name="tenantId" value={tenantId} />
            <fieldset disabled={form.pending} className="grid min-w-0 gap-4 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-medium">{active ? "Substituir por outra concessão" : "Conceder um plano"}</legend>
              <FormField label="Plano" htmlFor="grant-plan" error={error("planKey")} hint="Só planos ativos (o padrão não pode ser concedido)." required>
                <Select {...fieldAria("grant-plan", { hint: true, error: error("planKey") })} name="planKey" defaultValue="" required>
                  <option value="" disabled>
                    Escolha um plano
                  </option>
                  {plans.map((plan) => (
                    <option key={plan.key} value={plan.key}>
                      {plan.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Válido até" htmlFor="grant-expires" error={error("expiresOn")} hint={`Opcional: em branco, vale até ser revogado. No máximo ${PLAN_GRANT_MAX_YEARS} anos.`}>
                <Input {...fieldAria("grant-expires", { hint: true, error: error("expiresOn") })} type="date" name="expiresOn" min={today} max={addYears(today, PLAN_GRANT_MAX_YEARS)} />
              </FormField>
              <FormField label="Motivo" htmlFor="grant-reason" error={error("reason")} hint="Fica registrado na auditoria (ex.: parceria, empresa de testes)." className="sm:col-span-2" required>
                <Textarea {...fieldAria("grant-reason", { hint: true, error: error("reason") })} name="reason" maxLength={PLAN_GRANT_REASON_MAX} rows={2} required />
              </FormField>
            </fieldset>
            <FormError state={form.state} />
            <div className="flex justify-end">
              <SubmitButton pending={form.pending} pendingLabel="Concedendo…" disabled={plans.length === 0}>
                <Gift aria-hidden="true" />
                {active ? "Substituir concessão" : "Conceder plano"}
              </SubmitButton>
            </div>
          </form>
        )}

        {grants && grants.history.length > 0 ? (
          <section aria-labelledby="grant-history" className="space-y-2">
            <h3 id="grant-history" className="text-sm font-medium">
              Histórico
            </h3>
            <ul className="divide-y divide-border rounded-lg border border-border text-sm">
              {grants.history.map((grant) => {
                const status = planGrantStatusMeta(grant.status);
                return (
                  <li key={grant.id} className="space-y-1 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">
                        {grant.planName} <span className="font-normal text-muted-foreground">· {formatDate(grant.startsAt)} {grantUntilText(grant.expiresAt)}</span>
                      </span>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    <p className="text-muted-foreground">{grant.reason}</p>
                    <p className="text-xs text-muted-foreground">
                      Por {grant.grantedBy}
                      {grant.revokedAt ? ` · encerrada em ${formatDateTime(grant.revokedAt)}${grant.revokedBy ? ` por ${grant.revokedBy}` : ""}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </CardContent>
      {active ? (
        <ConfirmDialog
          open={confirmingRevoke}
          onOpenChange={setConfirmingRevoke}
          title={`Revogar o plano ${active.planName} de ${tenantName}?`}
          description="A concessão termina agora e a empresa volta ao plano da assinatura (se houver) ou ao plano padrão. Nada é apagado: só novos cadastros acima dos limites ficam bloqueados."
          confirmLabel="Revogar concessão"
          destructive
          pending={revoking}
          onConfirm={() => run(() => revokePlanGrantAction(tenantId), { onSuccess: () => setConfirmingRevoke(false) })}
        />
      ) : null}
    </Card>
  );
}
