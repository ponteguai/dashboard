"use client";

import { Plus } from "lucide-react";
import { publishProductAction } from "@/app/(dashboard)/products/actions";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/ui/form-field";
import { Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";

/** Publishes an existing catalog product in this store (visible, no price override). */
export function PublishExistingForm({ storeId, options }: { storeId: string; options: { id: string; label: string }[] }) {
  const form = useFormAction(publishProductAction, { successMessage: "Produto publicado na loja.", resetOnSuccess: true });

  if (options.length === 0) {
    return <p className="text-sm text-muted-foreground">Todos os produtos ativos do catálogo já estão publicados nesta loja.</p>;
  }

  return (
    <form onSubmit={form.onSubmit} noValidate className="space-y-3">
      <input type="hidden" name="storeId" value={storeId} />
      <input type="hidden" name="visible" value="on" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <FormField label="Publicar produto do catálogo" htmlFor="publish-product" error={form.fieldError("productId")} className="flex-1">
          <Select id="publish-product" name="productId" defaultValue="">
            <option value="" disabled>
              Escolha um produto…
            </option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </Select>
        </FormField>
        <SubmitButton pending={form.pending} pendingLabel="Publicando…">
          <Plus aria-hidden="true" />
          Publicar
        </SubmitButton>
      </div>
      <FormError state={form.state} />
    </form>
  );
}
