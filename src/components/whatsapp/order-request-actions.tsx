"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { approveOrderRequestAction, rejectOrderRequestAction } from "@/app/(dashboard)/order-requests/actions";
import { FormError } from "@/components/forms/form-error";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Switch } from "@/components/ui/switch";
import { useFormAction } from "@/hooks/use-form-action";
import { useRunAction } from "@/hooks/use-run-action";
import type { OrderRequestItem } from "@/lib/api/types";
import { orderTotal } from "@/lib/domain/orders";
import { formatBRL } from "@/lib/format/money";
import { parseLinePrices } from "@/lib/schemas/assistant";

/** Staff price each requested line; approving creates the real order (pending payment) and opens it. */
export function ApproveRequestForm({ requestId, items }: { requestId: string; items: OrderRequestItem[] }) {
  const [texts, setTexts] = useState<string[]>(() => items.map(() => ""));
  const [showErrors, setShowErrors] = useState(false);
  const form = useFormAction(approveOrderRequestAction);

  const parsed = parseLinePrices(texts);
  const total = parsed.ok ? orderTotal(items.map((item, index) => ({ quantity: item.quantity, unitPriceCents: parsed.cents[index] ?? 0 }))) : null;
  const hasZero = parsed.ok && parsed.cents.some((cents) => cents === 0);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        if (!parsed.ok) {
          event.preventDefault();
          setShowErrors(true);
          return;
        }
        form.onSubmit(event);
      }}
      className="space-y-3"
    >
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="unitPricesCents" value={parsed.ok ? JSON.stringify(parsed.cents) : "[]"} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Preço unitário de cada item</legend>
        <ul className="space-y-2">
          {items.map((item, index) => {
            const invalid = showErrors && !parsed.ok && parsed.index === index;
            const cents = parsed.ok ? parsed.cents[index] : undefined;
            return (
              <li key={index} className="grid grid-cols-[1fr_9rem] items-center gap-3">
                <label htmlFor={`price-${requestId}-${index}`} className="min-w-0 text-sm">
                  <span className="block truncate font-medium">{item.description}</span>
                  <span className="text-xs text-muted-foreground">
                    {item.quantity} un.{cents !== undefined ? ` · subtotal ${formatBRL(cents * item.quantity)}` : ""}
                  </span>
                </label>
                <div className="relative">
                  <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                    R$
                  </span>
                  <Input
                    id={`price-${requestId}-${index}`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0,00"
                    value={texts[index]}
                    aria-invalid={invalid ? true : undefined}
                    aria-describedby={invalid ? `price-error-${requestId}` : undefined}
                    className="pl-9 text-right tabular-nums"
                    onChange={(event) => setTexts((current) => current.map((entry, position) => (position === index ? event.target.value : entry)))}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        {showErrors && !parsed.ok ? (
          <p id={`price-error-${requestId}`} role="alert" className="text-xs font-medium text-destructive">
            Informe um preço válido para o item {parsed.index + 1}.
          </p>
        ) : null}
        {form.fieldError("unitPricesCents") ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {form.fieldError("unitPricesCents")}
          </p>
        ) : null}
      </fieldset>
      {hasZero ? <Alert tone="warning">Itens com preço zero não podem ser cobrados por link de pagamento. Marque o pedido como pago manualmente depois, se for o caso.</Alert> : null}
      <label className="flex items-start gap-3">
        <Switch name="notifyCustomer" defaultChecked aria-describedby={`notify-quote-${requestId}`} className="mt-0.5" />
        <span className="text-sm">
          <span className="block font-medium">Enviar a cotação ao cliente por WhatsApp</span>
          <span id={`notify-quote-${requestId}`} className="text-muted-foreground">
            O cliente recebe os itens, o total e, se a loja tem Pagar.me configurado, o link de pagamento, pelo canal de WhatsApp da loja.
          </span>
        </span>
      </label>
      <FormError state={form.state} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          Total do pedido: <strong className="tabular-nums">{total === null ? "—" : formatBRL(total)}</strong>
        </p>
        <SubmitButton pending={form.pending} pendingLabel="Aprovando…">
          <Check aria-hidden="true" />
          Aprovar e criar pedido
        </SubmitButton>
      </div>
    </form>
  );
}

export function RejectRequestButton({ requestId, contact }: { requestId: string; contact: string }) {
  const { run, pending } = useRunAction();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={pending} aria-busy={pending} onClick={() => setOpen(true)}>
        {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <X aria-hidden="true" />}
        Recusar
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Recusar esta solicitação?"
        description={`Nenhum pedido será criado para ${contact}. A solicitação fica registrada como recusada; avise o cliente pela conversa, se quiser.`}
        confirmLabel="Recusar solicitação"
        destructive
        pending={pending}
        onConfirm={() => run(() => rejectOrderRequestAction(requestId), { onSuccess: () => setOpen(false) })}
      />
    </>
  );
}
