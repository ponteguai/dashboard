"use client";

import { useState } from "react";
import { Loader2, RefreshCw, Share2 } from "lucide-react";
import { issueShareLinkAction } from "@/app/(dashboard)/orders/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { CopyButton } from "@/components/ui/copy-button";
import { useRunAction } from "@/hooks/use-run-action";

/** Issues the customer-facing tracking link. The token is returned once by the API and rotates on every issue. */
export function ShareLinkPanel({ orderId }: { orderId: string }) {
  const { run, pending } = useRunAction();
  const [issued, setIssued] = useState<{ url: string | null; token: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const issue = () =>
    run(() => issueShareLinkAction(orderId), {
      onSuccess: (result) => {
        setIssued({ url: result.url, token: result.token });
        setConfirmOpen(false);
      },
    });

  return (
    <div className="space-y-3">
      {issued?.url ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Link para o cliente</p>
          <div className="flex items-center gap-2">
            <input readOnly aria-label="Link de acompanhamento do cliente" value={issued.url} onFocus={(event) => event.currentTarget.select()} className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-secondary/50 px-3 text-xs" />
            <CopyButton value={issued.url} ariaLabel="Copiar link de acompanhamento" size="icon-sm" />
          </div>
          <p className="text-xs text-muted-foreground">Mostrado apenas agora. Gerar um novo link invalida este.</p>
        </div>
      ) : null}

      {issued && !issued.url ? (
        <Alert tone="warning" title="URL da loja não configurada">
          <p>
            Defina <code>NEXT_PUBLIC_STOREFRONT_URL</code> (ou ative um domínio próprio da loja) para montar o link completo. Código do pedido para o cliente:
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded bg-white/60 px-2 py-1 text-xs">{issued.token}</code>
            <CopyButton value={issued.token} ariaLabel="Copiar código" size="icon-sm" />
          </div>
        </Alert>
      ) : null}

      <Button size="sm" variant="outline" disabled={pending} aria-busy={pending} onClick={() => (issued ? setConfirmOpen(true) : issue())}>
        {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : issued ? <RefreshCw aria-hidden="true" /> : <Share2 aria-hidden="true" />}
        {pending && !issued ? "Gerando…" : issued ? "Gerar novo link" : "Gerar link de acompanhamento"}
      </Button>
      <p className="text-xs text-muted-foreground">O cliente acompanha pagamento e envios sem precisar de conta. Cada novo link invalida o anterior.</p>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Gerar um novo link?"
        description="O link atual deixará de funcionar. Envie o novo link ao cliente."
        confirmLabel="Gerar novo link"
        pending={pending}
        onConfirm={issue}
      />
    </div>
  );
}
