"use client";

import { useId, useRef, useState } from "react";
import { createPlanAction, updatePlanAction } from "@/app/admin/plans/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Checkbox, Input, Textarea } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { formDataToObject } from "@/lib/actions/form";
import type { AdminPlan, PlanLimits } from "@/lib/api/types";
import { fingerprintOf, keyFor, newIdempotencyKey, type KeyState } from "@/lib/domain/idempotency";
import {
  feeBpsToPercentInput,
  limitFieldName,
  PLAN_DESCRIPTION_MAX,
  PLAN_LIMIT_FIELDS,
  PLAN_NAME_MAX,
  PLAN_TRIAL_DAYS_MAX,
  unlimitedFieldName,
} from "@/lib/domain/plans";
import { createPlanFormSchema, planLimitsFormSchema, updatePlanFormSchema } from "@/lib/schemas/admin-plans";
import { cn } from "@/lib/utils";

/** Create (`plan` absent) or edit a subscription plan. The default plan has no trial field. */
export function PlanForm({ plan }: { plan?: AdminPlan }) {
  const editing = Boolean(plan);
  const action = useFormAction(editing ? updatePlanAction : createPlanAction);
  const form = useClientValidation(action, validateWith(editing ? updatePlanFormSchema : createPlanFormSchema, planLimitsFormSchema));
  const error = form.fieldError;
  const [priceSource, setPriceSource] = useState<"new" | "existing">("new");
  const keyInput = useRef<HTMLInputElement>(null);
  const keyState = useRef<KeyState | null>(null);

  // The same data keeps its Idempotency-Key across retries (a timeout must not create two plans); new data gets a new key
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!editing && keyInput.current && !action.pending) {
      const fields = formDataToObject(new FormData(event.currentTarget));
      delete fields.idempotencyKey;
      keyState.current = keyFor(keyState.current, fingerprintOf(fields), () => newIdempotencyKey("plan"));
      keyInput.current.value = keyState.current.key;
    }
    form.onSubmit(event);
  }

  return (
    <form onSubmit={onSubmit} onChange={form.onChange} noValidate>
      <fieldset disabled={action.pending} className="min-w-0 space-y-6">
        {plan ? <input type="hidden" name="planId" value={plan.id} /> : <input ref={keyInput} type="hidden" name="idempotencyKey" defaultValue="" />}

        <Card>
          <CardHeader>
            <CardTitle>Dados do plano</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {plan ? (
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Chave</p>
                <p className="text-sm">
                  <code className="rounded bg-secondary px-1.5 py-0.5">{plan.key}</code>
                  <span className="ml-2 text-xs text-muted-foreground">não pode ser alterada</span>
                </p>
              </div>
            ) : (
              <FormField
                label="Chave"
                htmlFor="plan-key"
                error={error("key")}
                hint="Identificador fixo do plano (não muda depois): 2 a 31 caracteres entre letras minúsculas, números, _ e -. Ex.: pro, plus-2027."
                required
              >
                <Input {...fieldAria("plan-key", { hint: true, error: error("key") })} name="key" maxLength={31} autoComplete="off" spellCheck={false} placeholder="pro" required />
              </FormField>
            )}
            <FormField label="Nome" htmlFor="plan-name" error={error("name")} hint="Como as empresas veem o plano." required>
              <Input {...fieldAria("plan-name", { hint: true, error: error("name") })} name="name" defaultValue={plan?.name} maxLength={PLAN_NAME_MAX} autoComplete="off" required />
            </FormField>
            <FormField label="Descrição" htmlFor="plan-description" error={error("description")} hint={`Opcional, até ${PLAN_DESCRIPTION_MAX} caracteres.`} className="sm:col-span-2">
              <Textarea {...fieldAria("plan-description", { hint: true, error: error("description") })} name="description" defaultValue={plan?.description ?? ""} maxLength={PLAN_DESCRIPTION_MAX} rows={2} />
            </FormField>
            <FormField label="Ordem na lista" htmlFor="plan-sort" error={error("sortOrder")} hint="Menor aparece primeiro (de -1000 a 1000).">
              <Input {...fieldAria("plan-sort", { hint: true, error: error("sortOrder") })} name="sortOrder" inputMode="numeric" defaultValue={String(plan?.sortOrder ?? 0)} />
            </FormField>
          </CardContent>
        </Card>

        {!plan ? (
          <Card>
            <CardHeader className="sm:flex-col sm:items-start">
              <CardTitle>Preço mensal</CardTitle>
              <CardDescription>O plano é cobrado por mês, em reais, pelo Stripe.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <fieldset className="space-y-2">
                <legend className="sr-only">Origem do preço</legend>
                <label className="flex items-start gap-3 text-sm">
                  <input type="radio" name="priceSource" value="new" checked={priceSource === "new"} onChange={() => setPriceSource("new")} className="mt-0.5 accent-primary" />
                  <span>
                    <span className="block font-medium">Criar o preço no Stripe</span>
                    <span className="text-muted-foreground">A plataforma cria o produto e o preço mensal em BRL.</span>
                  </span>
                </label>
                <label className="flex items-start gap-3 text-sm">
                  <input type="radio" name="priceSource" value="existing" checked={priceSource === "existing"} onChange={() => setPriceSource("existing")} className="mt-0.5 accent-primary" />
                  <span>
                    <span className="block font-medium">Usar um preço que já existe no Stripe (avançado)</span>
                    <span className="text-muted-foreground">Precisa estar ativo, ser mensal, em BRL e com valor fixo; o valor é lido do Stripe.</span>
                  </span>
                </label>
              </fieldset>
              {priceSource === "new" ? (
                <FormField label="Preço mensal" htmlFor="plan-price" error={error("monthlyPriceCents")} hint="Mínimo R$ 1,00." required className="max-w-xs">
                  <MoneyInput {...fieldAria("plan-price", { hint: true, error: error("monthlyPriceCents") })} name="monthlyPriceCents" required />
                </FormField>
              ) : (
                <FormField label="ID do preço no Stripe" htmlFor="plan-stripe-price" error={error("stripePriceId")} hint="Ex.: price_1Q2w3E4r5T6y." required className="max-w-md">
                  <Input {...fieldAria("plan-stripe-price", { hint: true, error: error("stripePriceId") })} name="stripePriceId" autoComplete="off" spellCheck={false} placeholder="price_..." required />
                </FormField>
              )}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader className="sm:flex-col sm:items-start">
            <CardTitle>Taxa{plan?.isDefault ? "" : " e período de teste"}</CardTitle>
            <CardDescription>A taxa incide sobre o faturamento da empresa e vai na fatura de renovação da assinatura.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Taxa sobre o faturamento (%)"
              htmlFor="plan-fee"
              error={error("feePercent")}
              hint={editing ? "De 0 a 100. Ex.: 2 ou 1,5. Uma mudança vale a partir da próxima fatura de renovação de cada assinante (não é retroativa)." : "De 0 a 100. Ex.: 2 ou 1,5."}
              required
            >
              <div className="relative">
                <Input
                  {...fieldAria("plan-fee", { hint: true, error: error("feePercent") })}
                  name="feePercent"
                  inputMode="decimal"
                  autoComplete="off"
                  defaultValue={plan ? feeBpsToPercentInput(plan.feeBps) : ""}
                  placeholder="2"
                  className="pr-8"
                  required
                />
                <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  %
                </span>
              </div>
            </FormField>
            {plan?.isDefault ? (
              <p className="self-center text-sm text-muted-foreground">O plano padrão não tem período de teste nem preço.</p>
            ) : (
              <FormField
                label="Dias de teste"
                htmlFor="plan-trial"
                error={error("trialDays")}
                hint={`De 0 a ${PLAN_TRIAL_DAYS_MAX}. Só para a primeira assinatura de uma empresa${editing ? "; vale para assinaturas iniciadas depois da alteração" : ""}.`}
              >
                <Input {...fieldAria("plan-trial", { hint: true, error: error("trialDays") })} name="trialDays" inputMode="numeric" defaultValue={String(plan?.trialDays ?? 0)} />
              </FormField>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="sm:flex-col sm:items-start">
            <CardTitle>Limites</CardTitle>
            <CardDescription>
              Informe um número ou marque «Ilimitado». Os limites valem na hora para novas adições e nada é apagado: abaixo do uso atual, só bloqueiam novas lojas, membros,
              números e agentes (e o uso de IA no mês). Os mensais contam o mês do calendário.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {PLAN_LIMIT_FIELDS.map((field) => (
              <LimitField key={field.key} field={field} initial={plan ? plan.limits[field.key] : undefined} error={error(limitFieldName(field.key))} onUnlimitedChange={() => form.clearError(limitFieldName(field.key))} />
            ))}
          </CardContent>
        </Card>

        <FormError state={action.state} />
        <Card>
          <CardFooter>
            <SubmitButton pending={action.pending} pendingLabel={editing ? "Salvando…" : "Criando…"}>
              {editing ? "Salvar alterações" : "Criar plano"}
            </SubmitButton>
          </CardFooter>
        </Card>
      </fieldset>
    </form>
  );
}

interface LimitFieldProps {
  field: (typeof PLAN_LIMIT_FIELDS)[number];
  /** The plan's value (`null` = unlimited); `undefined` on a new plan. */
  initial: PlanLimits[keyof PlanLimits] | undefined;
  error?: string;
  onUnlimitedChange: () => void;
}

/** One limit: a whole number, or "Ilimitado" (which disables the number so it is not sent). */
function LimitField({ field, initial, error, onUnlimitedChange }: LimitFieldProps) {
  const id = useId();
  const inputId = `${id}-limit`;
  const [unlimited, setUnlimited] = useState(initial === null);

  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">{field.label}</legend>
      <div className="flex items-center gap-3">
        <Input
          {...fieldAria(inputId, { hint: Boolean(field.hint), error })}
          name={limitFieldName(field.key)}
          aria-label={`${field.label}: quantidade`}
          inputMode="numeric"
          autoComplete="off"
          defaultValue={typeof initial === "number" ? String(initial) : ""}
          disabled={unlimited}
          placeholder={unlimited ? "Ilimitado" : "0"}
          className={cn("max-w-[10rem]", unlimited && "text-muted-foreground")}
        />
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            name={unlimitedFieldName(field.key)}
            checked={unlimited}
            onChange={(event) => {
              setUnlimited(event.target.checked);
              onUnlimitedChange();
            }}
          />
          Ilimitado
        </label>
      </div>
      {field.hint ? (
        <p id={`${inputId}-hint`} className="text-xs text-muted-foreground">
          {field.hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${inputId}-error`} role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
