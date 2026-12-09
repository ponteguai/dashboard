"use client";

import { useState, useTransition } from "react";
import { setAiAccessAction } from "@/app/(dashboard)/settings/ai-access/actions";
import { Alert } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { DISABLE_CONFIRM, ENABLE_CONFIRM } from "@/lib/domain/ai-access";

/**
 * The owner's switch. It always shows the state the server returned (`enabled` comes from the page): a click only opens
 * the confirmation, and the page re-renders with the saved state once the Server Action finishes.
 */
export function AiAccessSwitch({ enabled }: { enabled: boolean }) {
  const [target, setTarget] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const confirm = target === false ? DISABLE_CONFIRM : ENABLE_CONFIRM;

  function apply() {
    if (target === null) return;
    const wanted = target;
    setError(null);
    startTransition(async () => {
      try {
        const result = await setAiAccessAction(wanted);
        if (result.ok) toast.success(result.message ?? "Acesso por IA atualizado.");
        else setError(result.error);
      } catch {
        setError("Ocorreu um erro inesperado. Tente novamente.");
      }
      setTarget(null);
    });
  }

  return (
    <div className="space-y-3">
      <label className="flex items-start gap-3">
        <Switch
          checked={enabled}
          disabled={pending}
          aria-describedby="ai-access-help"
          onChange={(event) => {
            setError(null);
            setTarget(event.target.checked);
          }}
        />
        <span className="text-sm">
          <span className="block font-medium">Permitir que assistentes de IA acessem esta empresa</span>
          <span id="ai-access-help" className="block text-muted-foreground">
            {enabled ? "Ligado: quem tem função na empresa pode conectar um assistente de IA." : "Desligado: nenhum assistente de IA consegue alterar ou ler os dados da empresa."}
          </span>
        </span>
      </label>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        title={confirm.title}
        description={confirm.description}
        confirmLabel={pending ? "Salvando…" : confirm.confirmLabel}
        destructive={target === false}
        pending={pending}
        onConfirm={apply}
      />
    </div>
  );
}
