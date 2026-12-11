"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { createOrderAction, searchCustomersAction, searchProductsAction, type CustomerOption, type ProductOption } from "@/app/(dashboard)/orders/actions";
import { AsyncCombobox } from "@/components/forms/async-combobox";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Badge } from "@/components/ui/badge";
import { AddressSection } from "./address-section";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { fail, type ActionFailure } from "@/lib/actions/result";
import { CUSTOMER_KIND } from "@/lib/domain/status";
import { orderTotal, unitPriceFor } from "@/lib/domain/orders";
import { formatBRL } from "@/lib/format/money";
import { addressFormSchema } from "@/lib/schemas/address";
import { createOrderSchema } from "@/lib/schemas/orders";
import { cn } from "@/lib/utils";

interface CatalogLine {
  key: number;
  mode: "catalog";
  product: ProductOption | null;
  quantity: string;
}

interface CustomLine {
  key: number;
  mode: "custom";
  description: string;
  cents: number | null;
  quantity: string;
}

type Line = CatalogLine | CustomLine;

const toQuantity = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value) : 0);
const MAX_QUANTITY = 1_000_000;
const validQuantity = (quantity: number) => quantity > 0 && quantity <= MAX_QUANTITY;

const validateOrderFields = validateWith(createOrderSchema, addressFormSchema);

function validateOrderForm(formData: FormData, itemsComplete: boolean): ActionFailure | null {
  const failure = validateOrderFields(formData);
  const fieldErrors: Record<string, string> = { ...failure?.fieldErrors };
  if (!formData.get("storeId")) fieldErrors.storeId = "Loja: escolha uma loja.";
  if (!formData.get("customerId")) fieldErrors.customerId = "Cliente: escolha um cliente da lista.";
  if (!itemsComplete) fieldErrors.items = "Complete os itens destacados ou remova-os.";
  return Object.keys(fieldErrors).length > 0 ? fail("Revise os campos destacados e tente novamente.", { fieldErrors }) : null;
}

export function OrderForm({ stores, defaultStoreId }: { stores: { id: string; name: string }[]; defaultStoreId?: string }) {
  const action = useFormAction(createOrderAction);
  const nextKey = useRef(1);
  const [customer, setCustomer] = useState<CustomerOption | null>(null);
  const [lines, setLines] = useState<Line[]>([{ key: 0, mode: "catalog", product: null, quantity: "1" }]);
  const [showLineErrors, setShowLineErrors] = useState(false);

  const kind = customer?.kind ?? "retail";

  const priced = lines.map((line) => {
    if (line.mode === "catalog") {
      const unit = line.product ? unitPriceFor(line.product, kind) : null;
      return { line, unit, quantity: toQuantity(line.quantity), valid: Boolean(line.product) && validQuantity(toQuantity(line.quantity)) };
    }
    return {
      line,
      unit: line.cents,
      quantity: toQuantity(line.quantity),
      valid: line.description.trim() !== "" && line.cents !== null && validQuantity(toQuantity(line.quantity)),
    };
  });

  const total = orderTotal(priced.filter((entry) => entry.valid).map((entry) => ({ quantity: entry.quantity, unitPriceCents: entry.unit ?? 0 })));
  const allValid = priced.every((entry) => entry.valid);

  const itemsPayload = JSON.stringify(
    priced
      .filter((entry) => entry.valid)
      .map(({ line, quantity, unit }) =>
        line.mode === "catalog" ? { productId: line.product!.id, quantity } : { description: line.description.trim(), unitPriceCents: unit ?? 0, quantity },
      ),
  );

  const form = useClientValidation(action, (formData) => {
    setShowLineErrors(true);
    return validateOrderForm(formData, allValid);
  });

  const update = (key: number, patch: Partial<CatalogLine> | Partial<CustomLine>) =>
    setLines((current) => current.map((line) => (line.key === key ? ({ ...line, ...patch } as Line) : line)));

  const add = (mode: Line["mode"]) =>
    setLines((current) => [
      ...current,
      mode === "catalog"
        ? { key: nextKey.current++, mode, product: null, quantity: "1" }
        : { key: nextKey.current++, mode, description: "", cents: null, quantity: "1" },
    ]);

  const storeError = form.fieldError("storeId");
  const customerError = form.fieldError("customerId");
  const itemsError = form.fieldError("items");
  const notesError = form.fieldError("notes");

  return (
    <form noValidate onSubmit={form.onSubmit} onChange={form.onChange} className="space-y-6">
      <fieldset disabled={action.pending} className="min-w-0 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Loja e cliente</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField label="Loja" htmlFor="storeId" error={storeError} required>
            <Select {...fieldAria("storeId", { error: storeError })} name="storeId" defaultValue={defaultStoreId ?? stores[0]?.id ?? ""} required>
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label="Cliente"
            htmlFor="customer"
            error={customerError}
            hint={
              customer ? (
                `Cliente de ${CUSTOMER_KIND[customer.kind].toLowerCase()}`
              ) : (
                <>
                  Busque pelo nome, e-mail ou telefone.{" "}
                  <Link href="/customers/new" target="_blank" className="font-medium text-primary underline underline-offset-2">
                    Cadastrar novo cliente
                  </Link>
                </>
              )
            }
            required
          >
            <AsyncCombobox<CustomerOption>
              id="customer"
              name="customerId"
              placeholder="Buscar cliente…"
              search={searchCustomersAction}
              getKey={(item) => item.id}
              getLabel={(item) => item.name}
              onSelect={(selected) => {
                setCustomer(selected);
                form.clearError("customerId");
              }}
              invalid={Boolean(customerError)}
              describedBy={customerError ? "customer-error" : "customer-hint"}
              renderOption={(item) => (
                <span className="flex items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{item.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{item.email ?? item.phone ?? "Sem contato"}</span>
                  </span>
                  <Badge tone={item.kind === "wholesale" ? "info" : "neutral"}>{CUSTOMER_KIND[item.kind]}</Badge>
                </span>
              )}
            />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Itens</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => add("catalog")}>
              <Plus aria-hidden="true" /> Item do catálogo
            </Button>
            <Button variant="outline" size="sm" onClick={() => add("custom")}>
              <Plus aria-hidden="true" /> Item avulso
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {itemsError ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {itemsError}
            </p>
          ) : null}
          {lines.length === 0 ? <p className="text-sm text-muted-foreground">Adicione pelo menos um item.</p> : null}
          <ul className="space-y-3">
            {priced.map(({ line, unit, quantity, valid }, index) => {
              const incomplete = showLineErrors && !valid;
              const label = `Item ${index + 1}`;
              return (
                <li key={line.key} className={cn("rounded-lg border p-3", incomplete ? "border-destructive" : "border-border")}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      {label} <span className="font-normal text-muted-foreground">· {line.mode === "catalog" ? "do catálogo" : "avulso"}</span>
                    </span>
                    <Button variant="ghost" size="icon-sm" aria-label={`Remover ${label}`} onClick={() => setLines((current) => current.filter((entry) => entry.key !== line.key))}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[1fr_6rem_9rem]">
                    {line.mode === "catalog" ? (
                      <FormField label="Produto" htmlFor={`line-${line.key}-product`} error={showLineErrors && !line.product ? "Produto: escolha um produto da lista." : undefined}>
                        <AsyncCombobox<ProductOption>
                          id={`line-${line.key}-product`}
                          placeholder="Buscar produto por nome ou SKU…"
                          search={searchProductsAction}
                          getKey={(item) => item.id}
                          getLabel={(item) => item.name}
                          defaultValue={line.product}
                          invalid={showLineErrors && !line.product}
                          describedBy={showLineErrors && !line.product ? `line-${line.key}-product-error` : undefined}
                          onSelect={(product) => update(line.key, { product })}
                          renderOption={(item) => (
                            <span className="flex items-center justify-between gap-2">
                              <span className="min-w-0">
                                <span className="block truncate font-medium">{item.name}</span>
                                <span className="block truncate text-xs text-muted-foreground">SKU {item.sku}</span>
                              </span>
                              <span className="shrink-0 text-xs tabular-nums">{formatBRL(unitPriceFor(item, kind))}</span>
                            </span>
                          )}
                        />
                      </FormField>
                    ) : (
                      <FormField label="Descrição" htmlFor={`line-${line.key}-description`} error={showLineErrors && line.description.trim() === "" ? "Descrição do item: campo obrigatório." : undefined}>
                        <Input
                          {...fieldAria(`line-${line.key}-description`, { error: showLineErrors && line.description.trim() === "" ? "required" : undefined })}
                          value={line.description}
                          maxLength={300}
                          placeholder="Ex.: Frete extra, produto sob encomenda"
                          onChange={(event) => update(line.key, { description: event.target.value })}
                        />
                      </FormField>
                    )}
                    <FormField label="Qtd." htmlFor={`line-${line.key}-qty`} error={showLineErrors && !validQuantity(quantity) ? "Quantidade: use um inteiro de 1 a 1.000.000." : undefined}>
                      <Input
                        {...fieldAria(`line-${line.key}-qty`, { error: showLineErrors && !validQuantity(quantity) ? "invalid" : undefined })}
                        inputMode="numeric"
                        value={line.quantity}
                        onChange={(event) => update(line.key, { quantity: event.target.value })}
                      />
                    </FormField>
                    {line.mode === "custom" ? (
                      <FormField label="Preço unitário" htmlFor={`line-${line.key}-price`} error={showLineErrors && line.cents === null ? "Preço do item: informe um valor válido." : undefined}>
                        <MoneyInput {...fieldAria(`line-${line.key}-price`, { error: showLineErrors && line.cents === null ? "invalid" : undefined })} name={`line-${line.key}-price`} onCentsChange={(cents) => update(line.key, { cents })} />
                      </FormField>
                    ) : (
                      <div className="space-y-1.5">
                        <p className="text-sm font-medium">Preço unitário</p>
                        <p className="flex h-10 items-center text-sm tabular-nums">{unit === null ? "—" : formatBRL(unit)}</p>
                      </div>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {line.mode === "catalog" && line.product && kind === "wholesale" && line.product.wholesalePriceCents !== null
                        ? "Preço de atacado aplicado (cliente de atacado)."
                        : line.mode === "catalog" && line.product && kind === "wholesale"
                          ? "Este produto não tem preço de atacado: vale o de varejo."
                          : line.mode === "catalog"
                            ? "O preço vem do catálogo no momento da criação do pedido."
                            : "Item fora do catálogo: informe o preço manualmente."}
                    </span>
                    <span className="text-sm font-medium text-foreground tabular-nums">{valid && unit !== null ? formatBRL(unit * quantity) : null}</span>
                  </div>
                </li>
              );
            })}
          </ul>
          {customer?.kind === "wholesale" ? (
            <p className="text-xs text-muted-foreground">Cliente de atacado: produtos com preço de atacado usam esse valor automaticamente.</p>
          ) : null}
        </CardContent>
        <CardFooter className="justify-between">
          <span className="text-sm text-muted-foreground">Total do pedido</span>
          <output aria-live="polite" className="text-xl font-semibold tabular-nums">
            {formatBRL(total)}
          </output>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Endereço de entrega</CardTitle>
          <span className="text-xs text-muted-foreground">Opcional. Pode ser preenchido ou editado depois, na página do pedido.</span>
        </CardHeader>
        <CardContent>
          <AddressSection idPrefix="order-address" fieldError={form.fieldError} recipientFallback={customer?.name ?? null} />
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <FormField label="Observações" htmlFor="notes" error={notesError} hint="Visível apenas para a equipe. Até 2000 caracteres.">
            <Textarea {...fieldAria("notes", { hint: true, error: notesError })} name="notes" maxLength={2000} />
          </FormField>
        </CardContent>
      </Card>

      <input type="hidden" name="items" value={itemsPayload} />
      <FormError state={form.state} />
      <div className="flex justify-end">
        <SubmitButton pending={action.pending} pendingLabel="Criando…" disabled={lines.length === 0}>
          Criar pedido
        </SubmitButton>
      </div>
      </fieldset>
    </form>
  );
}
