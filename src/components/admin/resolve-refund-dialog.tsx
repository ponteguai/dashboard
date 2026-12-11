"use client";

import { useId, useState } from "react";
import { ShieldCheck, Loader2 } from "lucide-react";
import { resolveRefundAction } from "@/app/admin/refund-actions";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTrigger } from "@/components/ui/dialog";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Checkbox, Textarea } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import type { ActionFailure } from "@/lib/actions/result";
import type { AdminResolvedRefund, RefundResolution } from "@/lib/api/types";
import { checkResolveNote, RESOLVE_NOTE_MAX, RESOLVE_OUTCOME_LABELS } from "@/lib/domain/admin";
import { formatBRL } from "@/lib/format/money";

type Step = "form" | "confirm" | "result";

interface ResolveRefundDialogProps {
  refundId: string;
  orderReference: string;
  amountCents: number;
}

/**
 * Closes a refund the gateway never confirmed. The API reads nothing from Pagar.me: the admin must look at its panel
 * first, so the dialog warns, asks what was found (outcome + required note) and makes the admin tick that they checked.
 * Three steps: form, confirmation, result (including "already like this" when the call was a replay).
 */
export function ResolveRefundDialog({ refundId, orderReference, amountCents }: ResolveRefundDialogProps) {
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("form");
  const [outcome, setOutcome] = useState<RefundResolution>("succeeded");
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [done, setDone] = useState<{ refund: AdminResolvedRefund; replayed: boolean; message: string } | null>(null);

  function onOpenChange(next: boolean) {
    if (pending) return;
    if (next) {
      setStep("form");
      setOutcome("succeeded");
      setNote("");
      setChecked(false);
      setNoteError(null);
      setFailure(null);
      setDone(null);
    }
    setOpen(next);
  }

  function toConfirm() {
    const result = checkResolveNote(note);
    if (!result.ok) return setNoteError(result.message);
    setNoteError(null);
    setFailure(null);
    setStep("confirm");
  }

  async function submit() {
    setPending(true);
    setFailure(null);
    try {
      const result = await resolveRefundAction(refundId, outcome, note);
      if (result.ok) {
        setDone({ refund: result.refund, replayed: result.replayed, message: result.message ?? "" });
        setStep("result");
        toast.success(result.message ?? "Reembolso resolvido.");
      } else {
        setFailure(result);
        // A note problem is fixed on the form; anything else stays on the confirmation with the message
        if (result.fieldErrors?.note) {
          setNoteError(result.fieldErrors.note);
          setStep("form");
        }
      }
    } catch {
      setFailure({ ok: false, error: "Ocorreu um erro inesperado. Tente novamente." });
    } finally {
      setPending(false);
    }
  }

  const value = formatBRL(amountCents);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <ShieldCheck aria-hidden="true" />
          Resolver
          <span className="sr-only"> o reembolso de {value} do pedido {orderReference}</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        {step === "form" ? (
          <>
            <DialogHeader title={`Resolver reembolso de ${value}`} description={`Pedido #${orderReference}. O Pagar.me nunca confirmou este reembolso.`} />
            <div className="space-y-4">
              <Alert tone="warning" title="Verifique no painel da Pagar.me antes de confirmar">
                A API não consulta o gateway: o que você informar aqui é gravado como verdade e altera os valores do pedido. Só prossiga depois de ver, no painel da Pagar.me, se o dinheiro foi mesmo devolvido.
              </Alert>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">O que você encontrou no Pagar.me</legend>
                {(Object.keys(RESOLVE_OUTCOME_LABELS) as RefundResolution[]).map((value) => (
                  <label key={value} className="flex items-start gap-2 rounded-lg border border-border p-3 text-sm">
                    <input type="radio" name={`${ids}-outcome`} checked={outcome === value} onChange={() => setOutcome(value)} className="mt-0.5 accent-primary" />
                    <span>
                      <span className="block font-medium">{RESOLVE_OUTCOME_LABELS[value].label}</span>
                      <span className="text-muted-foreground">{RESOLVE_OUTCOME_LABELS[value].hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <FormField label="Observação (obrigatória)" htmlFor={`${ids}-note`} error={noteError ?? undefined} hint={`O que você conferiu e onde. Fica na auditoria. ${note.trim().length}/${RESOLVE_NOTE_MAX}`} required>
                <Textarea
                  {...fieldAria(`${ids}-note`, { hint: true, error: noteError ?? undefined })}
                  value={note}
                  maxLength={RESOLVE_NOTE_MAX}
                  rows={3}
                  onChange={(event) => {
                    setNote(event.target.value);
                    setNoteError(null);
                  }}
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button size="sm" onClick={toConfirm}>
                  Continuar
                </Button>
              </div>
            </div>
          </>
        ) : null}

        {step === "confirm" ? (
          <>
            <DialogHeader title="Confirmar resolução" description={`Reembolso de ${value} do pedido #${orderReference}.`} />
            <div className="space-y-4">
              <Alert tone={outcome === "succeeded" ? "warning" : "info"} title={outcome === "succeeded" ? "Marcar como concluído" : "Marcar como não realizado"}>
                {RESOLVE_OUTCOME_LABELS[outcome].hint} Um reembolso finalizado nunca é alterado depois.
              </Alert>
              <p className="rounded-md bg-secondary px-3 py-2 text-sm">
                <span className="text-muted-foreground">Observação: </span>
                {note.trim()}
              </p>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={checked} onChange={(event) => setChecked(event.target.checked)} className="mt-0.5" />
                <span>Conferi no painel da Pagar.me e o resultado acima é o que consta lá.</span>
              </label>
              {failure ? (
                <Alert tone="danger" title={failure.error}>
                  {failure.detail ?? "Nada foi alterado."}
                </Alert>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" disabled={pending} onClick={() => setStep("form")}>
                  Voltar
                </Button>
                <Button size="sm" variant={outcome === "succeeded" ? "default" : "destructive"} disabled={pending || !checked} aria-busy={pending} onClick={submit}>
                  {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
                  {pending ? "Enviando…" : outcome === "succeeded" ? "Confirmar: devolvido" : "Confirmar: não devolvido"}
                </Button>
              </div>
            </div>
          </>
        ) : null}

        {step === "result" && done ? (
          <>
            <DialogHeader title={done.replayed ? "Nada mudou" : "Reembolso resolvido"} description={`Pedido #${orderReference}`} />
            <div className="space-y-4">
              <p className="flex items-center gap-2 text-sm">
                <StatusBadge kind="refund" status={done.refund.status} />
                <span aria-live="polite">{done.message}</span>
              </p>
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
