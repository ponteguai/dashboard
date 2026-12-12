"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, Loader2, Trash2, XCircle } from "lucide-react";
import { deleteTenantAction, getTenantDeletionAction } from "@/app/admin/actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useRunAction } from "@/hooks/use-run-action";
import { toast } from "@/hooks/use-toast";
import type { AdminTenantDeletion } from "@/lib/api/types";
import { startPolling } from "@/lib/domain/polling";
import {
  confirmationMatches,
  currentDeletionStep,
  DELETION_POLL_INTERVAL_MS,
  DELETION_POLL_TIMEOUT_MS,
  DELETION_STEP_LABELS,
  deletionProgress,
  deletionStatusMeta,
} from "@/lib/domain/tenant-deletion";
import { formatDateTime } from "@/lib/format/date";

interface TenantDeletionProps {
  tenantId: string;
  tenantName: string;
  suspended: boolean;
  /** The deletion already on record, if any. */
  initial: AdminTenantDeletion | null;
}

/**
 * "Zona de perigo": the irreversible deletion of a company (also how LGPD erasure requests for a whole company are served).
 * Only for a suspended company, after retyping its exact name; then follows the background run until it ends. The API
 * re-checks everything: this card is only the UX.
 */
export function TenantDeletion({ tenantId, tenantName, suspended, initial }: TenantDeletionProps) {
  const ids = useId();
  const router = useRouter();
  const { run, pending } = useRunAction();
  const [deletion, setDeletion] = useState<AdminTenantDeletion | null>(initial);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pollingStopped, setPollingStopped] = useState(false);

  const running = deletion?.status === "running" && !deletion.resumable;

  useEffect(() => {
    if (!running) return;
    return startPolling<AdminTenantDeletion | null>({
      intervalMs: DELETION_POLL_INTERVAL_MS,
      timeoutMs: DELETION_POLL_TIMEOUT_MS,
      tick: async () => {
        const result = await getTenantDeletionAction(tenantId);
        if (!result.ok) throw new Error(result.error);
        return result.deletion;
      },
      isDone: (result) => !result || result.status !== "running" || result.resumable,
      onResult: (result) => {
        if (result) setDeletion(result);
      },
      onDone: (result) => {
        if (result?.status === "completed") {
          toast.success(`A empresa ${tenantName} foi excluída.`);
          router.push("/admin/tenants");
        } else if (result?.status === "failed") {
          toast.error("A exclusão parou em uma etapa. Veja o motivo e tente de novo.");
        }
      },
      onTimeout: () => setPollingStopped(true),
    });
  }, [running, tenantId, tenantName, router]);

  function onOpenChange(next: boolean) {
    if (pending) return;
    if (next) setTyped("");
    setOpen(next);
  }

  function submit() {
    run(() => deleteTenantAction(tenantId, typed), {
      onSuccess: (result) => {
        setDeletion(result.deletion);
        setPollingStopped(false);
        setOpen(false);
      },
    });
  }

  const matches = confirmationMatches(typed, tenantName);
  const resuming = Boolean(deletion && deletion.status !== "completed");
  const status = deletion ? deletionStatusMeta(deletion.status) : null;
  const progress = deletion ? deletionProgress(deletion) : null;
  const current = deletion ? currentDeletionStep(deletion) : null;

  return (
    <Card className="border-destructive/50 lg:col-span-2">
      <CardHeader className="sm:flex-col sm:items-start">
        <div className="flex w-full items-center justify-between gap-2">
          <CardTitle className="text-destructive">Zona de perigo</CardTitle>
          {status ? <Badge tone={status.tone}>{status.label}</Badge> : null}
        </div>
        <CardDescription>
          Excluir a empresa apaga de forma definitiva tudo o que é dela: lojas, catálogo, clientes, pedidos, pagamentos, reembolsos, envios, conversas e mensagens, agentes e números de
          WhatsApp, domínios próprios, imagens enviadas, equipe e convites, assinatura e histórico (auditoria). A assinatura no Stripe é cancelada na hora, sem reembolso proporcional,
          e a taxa sobre as vendas desde a última renovação é cobrada numa fatura final. As contas de login das pessoas não são apagadas (podem participar de outras empresas): só deixam
          de ser membros desta. Fica só um registro da plataforma: nome da empresa, quem excluiu e quando. Use também para pedidos de exclusão de dados (LGPD) da empresa inteira.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {deletion && progress ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Pedida em {formatDateTime(deletion.requestedAt)}
              {deletion.completedAt ? ` · concluída em ${formatDateTime(deletion.completedAt)}` : ""} · etapas {progress.done} de {progress.total}
              {deletion.attempts > 1 ? ` · tentativa ${deletion.attempts}` : ""}
            </p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label="Andamento da exclusão" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
              <div className="h-full bg-destructive transition-all" style={{ width: `${progress.percent}%` }} />
            </div>
            <ol className="space-y-1.5 text-sm">
              {deletion.steps.map((step) => {
                const failedHere = deletion.status === "failed" && step.key === current;
                const runningHere = deletion.status === "running" && step.key === current;
                return (
                  <li key={step.key} className="flex items-center gap-2">
                    {step.done ? (
                      <CheckCircle2 aria-hidden="true" className="size-4 text-success" />
                    ) : failedHere ? (
                      <XCircle aria-hidden="true" className="size-4 text-destructive" />
                    ) : runningHere && !deletion.resumable ? (
                      <Loader2 aria-hidden="true" className="size-4 animate-spin text-muted-foreground" />
                    ) : (
                      <Circle aria-hidden="true" className="size-4 text-muted-foreground" />
                    )}
                    <span className={step.done ? "" : "text-muted-foreground"}>{DELETION_STEP_LABELS[step.key]}</span>
                    <span className="sr-only">{step.done ? "(concluída)" : failedHere ? "(falhou)" : "(pendente)"}</span>
                  </li>
                );
              })}
            </ol>
            {deletion.status === "failed" && deletion.lastError ? (
              <Alert tone="danger" title="A exclusão parou">
                {deletion.lastError}. O que já foi feito não é refeito: corrija a causa (por exemplo, um provedor fora do ar) e tente de novo.
              </Alert>
            ) : null}
            {deletion.status === "running" && deletion.resumable ? (
              <Alert tone="warning" title="A exclusão parece interrompida">
                Nenhum progresso há mais de 15 minutos (o servidor pode ter reiniciado). Tente de novo para retomar de onde parou.
              </Alert>
            ) : null}
            {running && pollingStopped ? <p className="text-sm text-muted-foreground">Recarregue a página para ver o andamento.</p> : null}
            {deletion.status === "completed" ? <Alert tone="info" title="Empresa excluída">Todos os dados da empresa foram apagados.</Alert> : null}
          </div>
        ) : !suspended ? (
          <Alert tone="info" title="Suspenda a empresa primeiro">
            Só é possível excluir uma empresa suspensa. Depois que a exclusão começa, a suspensão não pode mais ser desfeita.
          </Alert>
        ) : null}

        {!deletion || deletion.resumable ? (
          <Button variant="destructive" disabled={!suspended && !deletion} onClick={() => onOpenChange(true)}>
            <Trash2 aria-hidden="true" />
            {resuming ? "Retomar exclusão" : "Excluir empresa"}
          </Button>
        ) : null}
      </CardContent>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader title={resuming ? `Retomar a exclusão de ${tenantName}` : `Excluir ${tenantName}`} description="Esta ação é irreversível." />
          <div className="space-y-4">
            <Alert tone="danger" title="Não há como desfazer">
              Todos os dados, arquivos, domínios e números de WhatsApp da empresa serão apagados e a assinatura será cancelada agora. A suspensão não poderá mais ser desfeita.
            </Alert>
            <FormField label="Digite o nome da empresa para confirmar" htmlFor={`${ids}-confirm`} hint={`Exatamente: ${tenantName}`} required>
              <Input
                {...fieldAria(`${ids}-confirm`, { hint: true })}
                value={typed}
                autoComplete="off"
                spellCheck={false}
                maxLength={200}
                onChange={(event) => setTyped(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && matches && !pending) submit();
                }}
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" disabled={pending} onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" size="sm" disabled={!matches || pending} aria-busy={pending} onClick={submit}>
                {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Trash2 aria-hidden="true" />}
                {resuming ? "Retomar exclusão" : "Excluir definitivamente"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
