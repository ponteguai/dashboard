"use client";

import { useState } from "react";
import { Eye, EyeOff, Store as StoreIcon } from "lucide-react";
import { publishProductAction, unpublishProductAction } from "@/app/(dashboard)/products/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Checkbox, Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { useRunAction } from "@/hooks/use-run-action";
import type { AdminStoreProduct } from "@/lib/api/types";
import { formatBRL } from "@/lib/format/money";
import { publishProductSchema } from "@/lib/schemas/products";

const validatePublication = validateWith(publishProductSchema);

interface Props {
  storeId: string;
  storeName: string;
  productId: string;
  retailPriceCents?: number;
  /** Present when the product is already published in the store. */
  entry: AdminStoreProduct | null;
  canWrite: boolean;
  /** Show the store name (product page) or hide it (inside the store page). */
  heading?: string;
}

/** Publish / unpublish a product in one store, with visibility, price override and position. */
export function StorePublicationRow({ storeId, storeName, productId, retailPriceCents, entry, canWrite, heading }: Props) {
  const action = useFormAction(publishProductAction, { successMessage: entry ? "Publicação atualizada." : "Produto publicado na loja." });
  const form = useClientValidation(action, validatePublication);
  const { run, pending: removing } = useRunAction();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const published = entry !== null;

  return (
    <li className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StoreIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          <h3 className="font-medium">{heading ?? storeName}</h3>
          {published ? (
            entry.visible ? (
              <Badge tone="success">
                <Eye aria-hidden="true" className="size-3" /> Publicado e visível
              </Badge>
            ) : (
              <Badge tone="warning">
                <EyeOff aria-hidden="true" className="size-3" /> Publicado, oculto
              </Badge>
            )
          ) : (
            <Badge>Não publicado</Badge>
          )}
          {published && !entry.productActive ? <Badge tone="danger">Produto inativo</Badge> : null}
        </div>
        {published ? <span className="text-sm text-muted-foreground">Preço na loja: {formatBRL(entry.effectivePriceCents)}</span> : null}
      </div>

      <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate className="grid gap-3 sm:grid-cols-[auto_1fr_7rem_auto] sm:items-end">
        <input type="hidden" name="storeId" value={storeId} />
        <input type="hidden" name="productId" value={productId} />
        <label className="flex h-10 items-center gap-2 text-sm">
          <Checkbox name="visible" defaultChecked={entry?.visible ?? true} disabled={!canWrite} />
          Visível na loja
        </label>
        <FormField label="Preço nesta loja (opcional)" htmlFor={`price-${storeId}`} error={form.fieldError("priceCents")} hint={retailPriceCents === undefined ? "Vazio usa o preço de varejo do produto." : `Vazio usa o preço de varejo (${formatBRL(retailPriceCents)}).`}>
          <MoneyInput {...fieldAria(`price-${storeId}`, { hint: true, error: form.fieldError("priceCents") })} name="priceCents" defaultCents={entry?.priceCents} disabled={!canWrite} />
        </FormField>
        <FormField label="Posição" htmlFor={`position-${storeId}`} error={form.fieldError("position")}>
          <Input {...fieldAria(`position-${storeId}`, { error: form.fieldError("position") })} name="position" inputMode="numeric" defaultValue={entry?.position ?? 0} disabled={!canWrite} />
        </FormField>
        {canWrite ? (
          <SubmitButton size="sm" pending={action.pending} pendingLabel="Salvando…">
            {published ? "Salvar" : "Publicar"}
          </SubmitButton>
        ) : null}
        <div className="sm:col-span-4">
          <FormError state={form.state} />
        </div>
      </form>

      {published && canWrite ? (
        <>
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setConfirmOpen(true)} disabled={removing}>
            Remover desta loja
          </Button>
          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title={`Remover da loja ${storeName}?`}
            description="O produto deixa de aparecer nesta loja. O catálogo e os pedidos antigos não são afetados."
            confirmLabel="Remover"
            destructive
            pending={removing}
            onConfirm={() => run(() => unpublishProductAction(storeId, productId), { onSuccess: () => setConfirmOpen(false) })}
          />
        </>
      ) : null}
    </li>
  );
}
