"use client";

import { useRef, useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { createAnnouncementAction, searchTenantsAction, updateAnnouncementAction, type TenantOption } from "@/app/admin/announcements/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Checkbox, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { formDataToObject } from "@/lib/actions/form";
import type { AdminAnnouncement, AnnouncementAudience, AnnouncementRecipientRoles } from "@/lib/api/types";
import { tenantStatusMeta } from "@/lib/domain/admin";
import {
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_FOOTER,
  ANNOUNCEMENT_MAX_TENANTS,
  ANNOUNCEMENT_SUBJECT_MAX,
  AUDIENCE_OPTIONS,
  RECIPIENT_ROLE_OPTIONS,
  type PlanChoice,
} from "@/lib/domain/announcements";
import { fingerprintOf, keyFor, newIdempotencyKey, type KeyState } from "@/lib/domain/idempotency";
import { createAnnouncementFormSchema, updateAnnouncementFormSchema } from "@/lib/schemas/admin-announcements";

interface AnnouncementFormProps {
  /** Absent: a new draft. */
  announcement?: AdminAnnouncement;
  plans: PlanChoice[];
  /** Names of the companies already chosen (edit). */
  initialTenants?: TenantOption[];
}

/** Create or edit an announcement draft: subject, body and who receives it. Saving never sends anything. */
export function AnnouncementForm({ announcement, plans, initialTenants = [] }: AnnouncementFormProps) {
  const editing = Boolean(announcement);
  const action = useFormAction(editing ? updateAnnouncementAction : createAnnouncementAction);
  const form = useClientValidation(action, validateWith(editing ? updateAnnouncementFormSchema : createAnnouncementFormSchema));
  const error = form.fieldError;
  const [audience, setAudience] = useState<AnnouncementAudience>(announcement?.audience ?? "all_active");
  const [planKeys, setPlanKeys] = useState<string[]>(announcement?.planKeys ?? []);
  const [tenants, setTenants] = useState<TenantOption[]>(initialTenants);
  const keyInput = useRef<HTMLInputElement>(null);
  const keyState = useRef<KeyState | null>(null);

  // The same data keeps its Idempotency-Key across retries (a timeout must not create two drafts); new data gets a new key
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!editing && keyInput.current && !action.pending) {
      const fields = formDataToObject(new FormData(event.currentTarget));
      delete fields.idempotencyKey;
      keyState.current = keyFor(keyState.current, fingerprintOf(fields), () => newIdempotencyKey("announcement"));
      keyInput.current.value = keyState.current.key;
    }
    form.onSubmit(event);
  }

  const togglePlan = (key: string, checked: boolean) => {
    setPlanKeys((current) => (checked ? [...current, key] : current.filter((item) => item !== key)));
    form.clearError("planKeys");
  };

  return (
    <form onSubmit={onSubmit} onChange={form.onChange} noValidate>
      <fieldset disabled={action.pending} className="min-w-0 space-y-6">
        {announcement ? <input type="hidden" name="announcementId" value={announcement.id} /> : <input ref={keyInput} type="hidden" name="idempotencyKey" defaultValue="" />}

        <Card>
          <CardHeader className="sm:flex-col sm:items-start">
            <CardTitle>Mensagem</CardTitle>
            <CardDescription>Aviso de serviço para os responsáveis pelas lojas (manutenção, novos preços). Salvar não envia nada.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField label="Assunto" htmlFor="announcement-subject" error={error("subject")} required>
              <Input {...fieldAria("announcement-subject", { error: error("subject") })} name="subject" defaultValue={announcement?.subject} maxLength={ANNOUNCEMENT_SUBJECT_MAX} autoComplete="off" required />
            </FormField>
            <FormField
              label="Mensagem"
              htmlFor="announcement-body"
              error={error("body")}
              hint={
                <>
                  Texto simples. Linha em branco separa parágrafos; linhas começando com «- » viram lista; «# » no início vira título; **negrito**; links https:// ficam clicáveis.
                  O e-mail termina com: “{ANNOUNCEMENT_FOOTER}”
                </>
              }
              required
            >
              <Textarea {...fieldAria("announcement-body", { hint: true, error: error("body") })} name="body" defaultValue={announcement?.body} maxLength={ANNOUNCEMENT_BODY_MAX} rows={12} required />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="sm:flex-col sm:items-start">
            <CardTitle>Quem recebe</CardTitle>
            <CardDescription>Cada endereço recebe uma única vez, mesmo que seja responsável por mais de uma empresa. Empresas suspensas ficam de fora, salvo indicação.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-medium">Empresas</legend>
              {AUDIENCE_OPTIONS.map((option) => (
                <label key={option.value} className="flex items-start gap-3 text-sm">
                  <input type="radio" name="audience" value={option.value} checked={audience === option.value} onChange={() => setAudience(option.value)} className="mt-0.5 accent-primary" />
                  <span>
                    <span className="block font-medium">{option.label}</span>
                    <span className="text-muted-foreground">{option.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <input type="hidden" name="planKeys" value={audience === "plan" ? planKeys.join(",") : ""} />
            {audience === "plan" ? (
              <fieldset className="space-y-2" aria-describedby={error("planKeys") ? "announcement-plans-error" : undefined}>
                <legend className="mb-1 text-sm font-medium">Planos</legend>
                {plans.map((plan) => (
                  <label key={plan.key} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={planKeys.includes(plan.key)} onChange={(event) => togglePlan(plan.key, event.target.checked)} />
                    {plan.name}
                    <code className="text-xs text-muted-foreground">{plan.key}</code>
                    {plan.archived ? <Badge>Arquivado</Badge> : null}
                  </label>
                ))}
                {error("planKeys") ? (
                  <p id="announcement-plans-error" role="alert" className="text-xs font-medium text-destructive">
                    {error("planKeys")}
                  </p>
                ) : null}
              </fieldset>
            ) : null}

            <input type="hidden" name="tenantIds" value={audience === "tenants" ? tenants.map((tenant) => tenant.id).join(",") : ""} />
            {audience === "tenants" ? (
              <TenantPicker
                selected={tenants}
                error={error("tenantIds")}
                onChange={(next) => {
                  setTenants(next);
                  form.clearError("tenantIds");
                }}
              />
            ) : null}

            {audience !== "all_active" ? (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox name="includeSuspended" defaultChecked={announcement?.includeSuspended ?? false} />
                Incluir empresas suspensas
              </label>
            ) : null}

            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-medium">Em cada empresa</legend>
              {RECIPIENT_ROLE_OPTIONS.map((option) => (
                <label key={option.value} className="flex items-center gap-3 text-sm">
                  <input
                    type="radio"
                    name="recipientRoles"
                    value={option.value}
                    defaultChecked={(announcement?.recipientRoles ?? "owners") === (option.value as AnnouncementRecipientRoles)}
                    className="accent-primary"
                  />
                  {option.label}
                </label>
              ))}
            </fieldset>
          </CardContent>
        </Card>

        <FormError state={action.state} />
        <Card>
          <CardFooter>
            <SubmitButton pending={action.pending} pendingLabel="Salvando…">
              {editing ? "Salvar rascunho" : "Criar rascunho"}
            </SubmitButton>
          </CardFooter>
        </Card>
      </fieldset>
    </form>
  );
}

/** Search companies by name and pick them (shown as removable chips). */
function TenantPicker({ selected, error, onChange }: { selected: TenantOption[]; error?: string; onChange: (tenants: TenantOption[]) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TenantOption[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const full = selected.length >= ANNOUNCEMENT_MAX_TENANTS;

  function search() {
    startTransition(async () => {
      const result = await searchTenantsAction(query);
      if (result.ok) {
        setResults(result.tenants);
        setSearchError(null);
      } else {
        setSearchError(result.error);
      }
    });
  }

  const add = (tenant: TenantOption) => {
    if (!selected.some((item) => item.id === tenant.id) && !full) onChange([...selected, tenant]);
  };

  return (
    <div className="space-y-3">
      <FormField label="Empresas específicas" htmlFor="announcement-tenant-search" error={error ?? searchError ?? undefined} hint={`Busque pelo nome (ou cole o ID) e adicione. Até ${ANNOUNCEMENT_MAX_TENANTS} empresas.`}>
        <div className="flex gap-2">
          <Input
            {...fieldAria("announcement-tenant-search", { hint: true, error: error ?? searchError ?? undefined })}
            type="search"
            value={query}
            maxLength={100}
            placeholder="Nome da empresa"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // Enter searches instead of submitting the whole form
              if (event.key === "Enter") {
                event.preventDefault();
                search();
              }
            }}
          />
          <Button type="button" variant="secondary" onClick={search} disabled={pending || query.trim().length < 2}>
            <Search aria-hidden="true" />
            Buscar
          </Button>
        </div>
      </FormField>

      {results ? (
        results.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma empresa encontrada.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border" aria-label="Resultados da busca">
            {results.map((tenant) => {
              const chosen = selected.some((item) => item.id === tenant.id);
              const status = tenantStatusMeta(tenant.status);
              return (
                <li key={tenant.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{tenant.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {tenant.planName} · <Badge tone={status.tone}>{status.label}</Badge>
                    </span>
                  </span>
                  <Button type="button" size="sm" variant="outline" disabled={chosen || full} onClick={() => add(tenant)}>
                    {chosen ? "Adicionada" : "Adicionar"}
                  </Button>
                </li>
              );
            })}
          </ul>
        )
      ) : null}

      {selected.length > 0 ? (
        <div>
          <p className="mb-2 text-sm font-medium">
            {selected.length} {selected.length === 1 ? "empresa escolhida" : "empresas escolhidas"}
          </p>
          <ul className="flex flex-wrap gap-2">
            {selected.map((tenant) => (
              <li key={tenant.id} className="flex items-center gap-1 rounded-full border border-border bg-secondary px-3 py-1 text-xs">
                {tenant.name}
                <button type="button" aria-label={`Remover ${tenant.name}`} className="rounded text-muted-foreground hover:text-foreground" onClick={() => onChange(selected.filter((item) => item.id !== tenant.id))}>
                  <X aria-hidden="true" className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
