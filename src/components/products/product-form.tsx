"use client";

import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Input, Textarea } from "@/components/ui/input";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { MoneyInput } from "@/components/ui/money-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { createProductAction, updateProductAction } from "@/app/(dashboard)/products/actions";
import { useFormAction } from "@/hooks/use-form-action";
import type { CatalogFacets, Product } from "@/lib/api/types";
import type { UploadsConfig } from "@/lib/domain/uploads";
import { createProductSchema, updateProductSchema } from "@/lib/schemas/products";
import { ProductClassification } from "./product-classification";
import { ProductImages } from "./product-images";

const validateCreate = validateWith(createProductSchema);
const validateUpdate = validateWith(updateProductSchema);
const EMPTY_FACETS: CatalogFacets = { brands: [], tags: [] };

interface ProductFormProps {
  product?: Product;
  readOnly?: boolean;
  /** Brands and tags already in the catalog, offered as suggestions. */
  facets?: CatalogFacets;
  /** Store used for image upload tickets (null: the tenant has no store yet). */
  uploadStoreId: string | null;
  uploads: UploadsConfig;
}

export function ProductForm({ product, readOnly = false, facets = EMPTY_FACETS, uploadStoreId, uploads }: ProductFormProps) {
  const editing = Boolean(product);
  const action = useFormAction(editing ? updateProductAction : createProductAction, { successMessage: editing ? "Produto salvo." : undefined });
  const form = useClientValidation(action, editing ? validateUpdate : validateCreate);
  const error = form.fieldError;
  const [uploading, setUploading] = useState(false);

  return (
    // A submit while a photo is still uploading would save the product without it
    <form onSubmit={(event) => (uploading ? event.preventDefault() : form.onSubmit(event))} onChange={form.onChange} noValidate>
      <fieldset disabled={readOnly || action.pending} className="min-w-0">
        <Card>
          <CardHeader>
            <CardTitle>{editing ? "Dados do produto" : "Novo produto"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {product ? <input type="hidden" name="productId" value={product.id} /> : null}
            <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
              <FormField
                label="SKU"
                htmlFor="sku"
                error={error("sku")}
                hint={
                  editing
                    ? "Código único. Letras, números, ponto, hífen e sublinhado."
                    : "Opcional: deixe em branco para gerar a partir do nome (ex.: DIOR-SAUVAGE-EAU-7K3F)."
                }
                required={editing}
              >
                <Input {...fieldAria("sku", { hint: true, error: error("sku") })} name="sku" defaultValue={product?.sku} maxLength={64} required={editing} />
              </FormField>
              <FormField label="Nome" htmlFor="name" error={error("name")} required>
                <Input {...fieldAria("name", { error: error("name") })} name="name" defaultValue={product?.name} maxLength={200} required />
              </FormField>
            </div>
            <FormField label="Descrição" htmlFor="description" error={error("description")} hint="Exibida nas lojas. Até 5000 caracteres.">
              <Textarea {...fieldAria("description", { hint: true, error: error("description") })} name="description" defaultValue={product?.description ?? ""} rows={4} maxLength={5000} />
            </FormField>
            <ProductClassification product={product} facets={facets} error={error} />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Preço de varejo" htmlFor="retailPrice" error={error("retailPriceCents")} required>
                <MoneyInput {...fieldAria("retailPrice", { error: error("retailPriceCents") })} name="retailPriceCents" defaultCents={product?.retailPriceCents} />
              </FormField>
              <FormField label="Preço de atacado (opcional)" htmlFor="wholesalePrice" error={error("wholesalePriceCents")} hint="Aplicado automaticamente a clientes de atacado.">
                <MoneyInput {...fieldAria("wholesalePrice", { hint: true, error: error("wholesalePriceCents") })} name="wholesalePriceCents" defaultCents={product?.wholesalePriceCents} />
              </FormField>
            </div>
            <ProductImages defaultUrls={product?.imageUrls} error={error("imageUrls")} storeId={uploadStoreId} uploads={uploads} onBusyChange={setUploading} />
            {editing ? (
              <label className="flex items-start gap-3 rounded-lg border border-border p-3">
                <Checkbox name="active" defaultChecked={product?.active} className="mt-0.5" />
                <span className="text-sm">
                  <span className="block font-medium">Produto ativo</span>
                  <span className="text-muted-foreground">Desativar esconde o produto de todas as lojas e impede novos pedidos, sem apagar o histórico.</span>
                </span>
              </label>
            ) : null}
            <FormError state={form.state} />
          </CardContent>
          {!readOnly ? (
            <CardFooter>
              <SubmitButton pending={action.pending} pendingLabel="Salvando…" disabled={uploading}>
                {uploading ? "Enviando imagens…" : editing ? "Salvar alterações" : "Criar produto"}
              </SubmitButton>
            </CardFooter>
          ) : null}
        </Card>
      </fieldset>
    </form>
  );
}
