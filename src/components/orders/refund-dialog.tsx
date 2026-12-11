"use client";

import { useId, useRef, useState } from "react";
import { Loader2, Undo2 } from "lucide-react";
import { createRefundAction } from "@/app/(dashboard)/orders/refund-actions";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Checkbox, Select, Textarea } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { toast } from "@/hooks/use-toast";
import type { ActionFailure } from "@/lib/actions/result";
import { REFUND_REASONS, type Refund, type RefundReason } from "@/lib/api/types";
import { afterAttempt, fingerprintOf, keyFor, newIdempotencyKey, outcomeOf, type KeyState } from "@/lib/domain/idempotency";
import { offersManualRefund, REFUND_NOTE_MAX, REFUND_REASON_LABELS, REFUND_SOURCE_HINTS, resolveRefundAmount, type RefundAmountMode } from "@/lib/domain/refunds";
import { refundCopy } from "@/lib/domain/test-mode";
import { formatBRL } from "@/lib/format/money";

interface RefundDialogProps {
  orderId: string;
  reference: string;
  /** What can still be refunded right now (total minus refunded minus pending). */
  remainingCents: number;
  /** A test order: the refund goes to the Pagar.me sandbox and no real money moves. */
  isTest?: boolean;
}

type Step = "form" | "confirm" | "result";

/**
 * "Reembolsar": amount (all or part), reason and note, then an explicit confirmation (irreversible, executed on the
 * store's Pagar.me account), then the outcome. One Idempotency-Key per attempt: retrying the same request after a
 * timeout replays it instead of refunding twice. Orders that cannot be refunded through the gateway (boleto, paid
 * outside it) get the "registrar reembolso manual" path.
 */
export function RefundDialog({ orderId, reference, remainingCents, isTest = false }: RefundDialogProps) {
  const ids = useId();
  const copy = refundCopy(isTest);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("form");
  const [mode, setMode] = useState<RefundAmountMode>("full");
  const [typedCents, setTypedCents] = useState<number | null>(null);
  const [reason, setReason] = useState<RefundReason>("customer_request");
  const [note, setNote] = useState("");
  const [manual, setManual] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{ refund: Refund; replayed: boolean; message: string } | null>(null);
  const [keyState, setKeyState] = useState<KeyState | null>(null);
  const inFlight = useRef(false);

  const amount = resolveRefundAmount(mode, typedCents, remainingCents);

  function reset() {
    setStep("form");
    setMode("full");
    setTypedCents(null);
    setReason("customer_request");
    setNote("");
    setManual(false);
    setUnderstood(false);
    setSubmitting(false);
    setFailure(null);
    setAmountError(null);
    setOutcome(null);
    setKeyState(null); // a new dialog is a new refund: a new key
  }

  function onOpenChange(next: boolean) {
    if (submitting) return;
    if (next) reset();
    setOpen(next);
  }

  function goToConfirm() {
    if (!amount.ok) {
      setAmountError(amount.message);
      return;
    }
    setAmountError(null);
    setFailure(null);
    setUnderstood(false);
    setStep("confirm");
  }

  async function submit(overrides: { manual?: boolean } = {}) {
    if (!amount.ok || inFlight.current) return;
    inFlight.current = true;
    try {
      await send(amount.amountCents, overrides);
    } finally {
      inFlight.current = false;
    }
  }

  async function send(amountCents: number, overrides: { manual?: boolean }) {
    const useManual = overrides.manual ?? manual;
    const trimmed = note.trim();
    const state = keyFor(keyState, fingerprintOf({ orderId, amountCents, reason, note: trimmed || undefined, manual: useManual }), newIdempotencyKey);
    setKeyState(state);
    setSubmitting(true);
    setFailure(null);
    const result = await createRefundAction({ orderId, idempotencyKey: state.key, amountCents, reason, note: trimmed || undefined, manual: useManual }).catch(
      () => ({ ok: false as const, error: "Não foi possível confirmar o resultado. Pode tentar de novo: a mesma tentativa não reembolsa duas vezes." }),
    );
    setSubmitting(false);
    setKeyState(afterAttempt(state, outcomeOf(result)));
    if (result.ok) {
      const message = result.message ?? "Reembolso registrado.";
      setOutcome({ refund: result.refund, replayed: result.replayed, message });
      setStep("result");
      toast.success(message);
      return;
    }
    setFailure(result);
    if (overrides.manual !== undefined) setManual(overrides.manual);
  }

  const summary = amount.ok ? formatBRL(amount.amountCents) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" disabled={remainingCents <= 0 && !open} title={remainingCents <= 0 && !open ? "Não há mais valor a reembolsar" : undefined}>
          <Undo2 aria-hidden="true" />
          Reembolsar
        </Button>
      </DialogTrigger>
      <DialogContent>
        {step === "form" ? (
          <>
            <DialogHeader title={`Reembolsar o pedido #${reference}`} description={`Ainda é possível reembolsar até ${formatBRL(remainingCents)}.`} />
            <div className="space-y-4">
              {copy.formNote ? <Alert tone="warning">{copy.formNote}</Alert> : null}
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Quanto reembolsar</legend>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name={`${ids}-mode`} checked={mode === "full"} onChange={() => setMode("full")} className="accent-primary" />
                  Valor total restante ({formatBRL(remainingCents)})
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name={`${ids}-mode`} checked={mode === "partial"} onChange={() => setMode("partial")} className="accent-primary" />
                  Valor parcial
                </label>
                {mode === "partial" ? (
                  <FormField label="Valor a reembolsar" htmlFor={`${ids}-amount`} error={amountError ?? undefined} hint={`No máximo ${formatBRL(remainingCents)}.`}>
                    <MoneyInput
                      id={`${ids}-amount`}
                      name="amount"
                      onCentsChange={(cents) => {
                        setTypedCents(cents);
                        setAmountError(null);
                      }}
                      aria-invalid={amountError ? true : undefined}
                      aria-describedby={[`${ids}-amount-hint`, amountError ? `${ids}-amount-error` : null].filter(Boolean).join(" ")}
                    />
                  </FormField>
                ) : null}
              </fieldset>

              <FormField label="Motivo" htmlFor={`${ids}-reason`}>
                <Select id={`${ids}-reason`} value={reason} onChange={(event) => setReason(event.target.value as RefundReason)}>
                  {REFUND_REASONS.map((value) => (
                    <option key={value} value={value}>
                      {REFUND_REASON_LABELS[value]}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Observação (opcional)" htmlFor={`${ids}-note`} hint={`Uso interno. ${note.length}/${REFUND_NOTE_MAX}`} error={failure?.fieldErrors?.note}>
                <Textarea id={`${ids}-note`} value={note} maxLength={REFUND_NOTE_MAX} rows={2} onChange={(event) => setNote(event.target.value)} />
              </FormField>

              <label className="flex items-start gap-2 rounded-lg border border-border p-3 text-sm">
                <Checkbox checked={manual} onChange={(event) => setManual(event.target.checked)} className="mt-0.5" />
                <span>
                  <span className="block font-medium">Registrar reembolso manual</span>
                  <span className="text-muted-foreground">
                    Marque quando o dinheiro já foi (ou será) devolvido ao comprador por outro meio, como transferência ou boleto. Nada é enviado ao Pagar.me: só fica registrado aqui.
                  </span>
                </span>
              </label>

              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button size="sm" onClick={goToConfirm}>
                  Continuar
                </Button>
              </div>
            </div>
          </>
        ) : null}

        {step === "confirm" && amount.ok ? (
          <>
            <DialogHeader title={manual ? `Registrar reembolso manual de ${summary}?` : `Reembolsar ${summary} agora?`} description={`Pedido #${reference} · ${REFUND_REASON_LABELS[reason]}`} />
            <div className="space-y-4">
              {manual ? (
                <Alert tone="info" title="Somente registro">
                  Nenhum valor será enviado pelo Pagar.me.{" "}
                  {isTest
                    ? "Como o pedido é de teste, não há dinheiro real a devolver; o registro só atualiza o pedido e pode avisar o comprador por e-mail."
                    : "Faça a devolução ao comprador por outro meio; este registro atualiza o pedido e pode avisar o comprador por e-mail."}
                </Alert>
              ) : (
                <Alert tone={isTest ? "info" : "warning"} title={copy.confirmTitle}>
                  {copy.confirmText}
                </Alert>
              )}
              {failure ? (
                <div className="space-y-3">
                  <Alert tone="danger" title="Não foi possível reembolsar">
                    {failure.error}
                  </Alert>
                  {offersManualRefund(failure.code) && !manual ? (
                    <div className="rounded-lg border border-border p-3 text-sm">
                      <p className="font-medium">Registrar um reembolso manual</p>
                      <p className="mt-1 text-muted-foreground">Se você devolveu o dinheiro ao comprador por outro meio (ou vai devolver), registre aqui para manter o pedido correto.</p>
                      <Button size="sm" variant="outline" className="mt-2" disabled={submitting} aria-busy={submitting} onClick={() => void submit({ manual: true })}>
                        {submitting ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
                        Registrar reembolso manual de {summary}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={understood} onChange={(event) => setUnderstood(event.target.checked)} className="mt-0.5" />
                <span>{manual ? "Confirmo que o dinheiro já foi ou será devolvido ao comprador por outro meio." : "Entendo que o reembolso não pode ser desfeito."}</span>
              </label>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" disabled={submitting} onClick={() => setStep("form")}>
                  Voltar
                </Button>
                <Button size="sm" variant={manual ? "default" : "destructive"} disabled={!understood || submitting} aria-busy={submitting} onClick={() => void submit()}>
                  {submitting ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
                  {submitting ? "Enviando…" : failure ? "Tentar de novo" : manual ? "Registrar reembolso" : "Reembolsar"}
                </Button>
              </div>
              {failure ? <p className="text-xs text-muted-foreground">Tentar de novo usa a mesma tentativa: se o primeiro envio chegou ao Pagar.me, o valor não é reembolsado duas vezes.</p> : null}
            </div>
          </>
        ) : null}

        {step === "result" && outcome ? (
          <>
            <DialogHeader title="Reembolso enviado" description={`Pedido #${reference}`} />
            <div className="space-y-4" aria-live="polite">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge kind="refund" status={outcome.refund.status} />
                <span className="text-sm font-medium tabular-nums">{formatBRL(outcome.refund.amountCents)}</span>
              </div>
              <Alert tone={outcome.refund.status === "pending" ? "info" : "success"}>{outcome.message}</Alert>
              <p className="text-xs text-muted-foreground">{REFUND_SOURCE_HINTS[outcome.refund.source]}</p>
              <div className="flex justify-end">
                <Button size="sm" onClick={() => onOpenChange(false)}>
                  Fechar
                </Button>
              </div>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
