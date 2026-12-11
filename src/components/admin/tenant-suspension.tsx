"use client";

import { useId, useState } from "react";
import { Ban, Loader2, RotateCcw } from "lucide-react";
import { setTenantSuspensionAction } from "@/app/admin/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTrigger } from "@/components/ui/dialog";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/input";
import { useRunAction } from "@/hooks/use-run-action";
import { checkSuspensionReason, SUSPENSION_REASON_MAX } from "@/lib/domain/admin";

interface TenantSuspensionProps {
  tenantId: string;
  tenantName: string;
  suspended: boolean;
}

/**
 * Suspend / reinstate a company. A reason is required (it goes to the audit log) and a confirmation step explains what
 * happens. The server re-checks the admin gate: this dialog is only the UX.
 */
export function TenantSuspension({ tenantId, tenantName, suspended }: TenantSuspensionProps) {
  const ids = useId();
  const { run, pending } = useRunAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onOpenChange(next: boolean) {
    if (pending) return;
    if (next) {
      setReason("");
      setConfirming(false);
      setError(null);
    }
    setOpen(next);
  }

  function next() {
    const checked = checkSuspensionReason(reason);
    if (!checked.ok) return setError(checked.message);
    setError(null);
    setConfirming(true);
  }

  function submit() {
    run(() => setTenantSuspensionAction(tenantId, !suspended, reason), { onSuccess: () => setOpen(false) });
  }

  const verb = suspended ? "Reativar empresa" : "Suspender empresa";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant={suspended ? "outline" : "destructive"}>
          {suspended ? <RotateCcw aria-hidden="true" /> : <Ban aria-hidden="true" />}
          {verb}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader title={`${verb}: ${tenantName}`} description="O motivo fica registrado na auditoria da plataforma." />
        {!confirming ? (
          <div className="space-y-4">
            <FormField label="Motivo" htmlFor={`${ids}-reason`} error={error ?? undefined} hint={`${reason.trim().length}/${SUSPENSION_REASON_MAX}`} required>
              <Textarea
                {...fieldAria(`${ids}-reason`, { hint: true, error: error ?? undefined })}
                value={reason}
                maxLength={SUSPENSION_REASON_MAX}
                rows={3}
                onChange={(event) => {
                  setReason(event.target.value);
                  setError(null);
                }}
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button size="sm" onClick={next}>
                Continuar
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {suspended ? (
              <Alert tone="info" title="Reativar a empresa">
                O painel, as lojas, as páginas de pedido e os domínios dela voltam a funcionar, assim como o atendimento por IA e os e-mails aos compradores.
              </Alert>
            ) : (
              <Alert tone="warning" title="Suspender a empresa">
                O painel dela passa a responder “conta suspensa” (só a assinatura continua acessível), as lojas, páginas de pedido e domínios saem do ar (404), o checkout é bloqueado e o atendimento por IA e os e-mails aos compradores param. A cobrança no Stripe continua. A suspensão pode ser desfeita.
              </Alert>
            )}
            <p className="rounded-md bg-secondary px-3 py-2 text-sm">
              <span className="text-muted-foreground">Motivo: </span>
              {reason.trim()}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
                Voltar
              </Button>
              <Button size="sm" variant={suspended ? "default" : "destructive"} disabled={pending} aria-busy={pending} onClick={submit}>
                {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
                {pending ? "Enviando…" : verb}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
