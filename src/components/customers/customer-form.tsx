"use client";

import { createCustomerAction, updateCustomerAction } from "@/app/(dashboard)/customers/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import type { Customer } from "@/lib/api/types";
import { CUSTOMER_KIND } from "@/lib/domain/status";
import { createCustomerSchema, updateCustomerSchema } from "@/lib/schemas/customers";

const validateCreate = validateWith(createCustomerSchema);
const validateUpdate = validateWith(updateCustomerSchema);

export function CustomerForm({ customer, readOnly = false }: { customer?: Customer; readOnly?: boolean }) {
  const editing = Boolean(customer);
  const action = useFormAction(editing ? updateCustomerAction : createCustomerAction, { successMessage: editing ? "Cliente salvo." : undefined });
  const form = useClientValidation(action, editing ? validateUpdate : validateCreate);
  const error = form.fieldError;

  return (
    <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate>
      <fieldset disabled={readOnly || action.pending} className="min-w-0">
        <Card>
          <CardHeader>
            <CardTitle>{editing ? "Dados do cliente" : "Novo cliente"}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {customer ? <input type="hidden" name="customerId" value={customer.id} /> : null}
            <FormField label="Nome" htmlFor="name" error={error("name")} required className="sm:col-span-2">
              <Input {...fieldAria("name", { error: error("name") })} name="name" defaultValue={customer?.name} maxLength={200} required autoComplete="off" />
            </FormField>
            <FormField label="Telefone / WhatsApp" htmlFor="phone" error={error("phone")} hint="Com DDD, por exemplo +55 11 91234-5678.">
              <Input {...fieldAria("phone", { hint: true, error: error("phone") })} name="phone" type="tel" defaultValue={customer?.phone ?? ""} maxLength={20} autoComplete="off" />
            </FormField>
            <FormField label="E-mail" htmlFor="email" error={error("email")}>
              <Input {...fieldAria("email", { error: error("email") })} name="email" type="email" defaultValue={customer?.email ?? ""} maxLength={254} autoComplete="off" />
            </FormField>
            <FormField label="Tipo de cliente" htmlFor="kind" error={error("kind")} hint="Clientes de atacado recebem o preço de atacado dos produtos que o têm." className="sm:col-span-2 sm:max-w-xs">
              <Select {...fieldAria("kind", { hint: true, error: error("kind") })} name="kind" defaultValue={customer?.kind ?? "retail"}>
                <option value="retail">{CUSTOMER_KIND.retail}</option>
                <option value="wholesale">{CUSTOMER_KIND.wholesale}</option>
              </Select>
            </FormField>
            <div className="sm:col-span-2">
              <FormError state={form.state} />
            </div>
          </CardContent>
          {!readOnly ? (
            <CardFooter>
              <SubmitButton pending={action.pending} pendingLabel="Salvando…">
                {editing ? "Salvar alterações" : "Criar cliente"}
              </SubmitButton>
            </CardFooter>
          ) : null}
        </Card>
      </fieldset>
    </form>
  );
}
