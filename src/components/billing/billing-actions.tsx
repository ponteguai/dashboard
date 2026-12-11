"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { openPortalAction, refreshBillingAction, startCheckoutAction } from "@/app/(dashboard)/settings/billing/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/hooks/use-run-action";
import { toast } from "@/hooks/use-toast";
import type { ActionResult } from "@/lib/actions/result";
import type { CheckoutReturn } from "@/lib/domain/billing";

/** Leaves the dashboard for Stripe (Checkout or Portal). The URL was validated by the Server Action. */
function useStripeRedirect() {
  const { run, pending } = useRunAction();
  const [redirecting, setRedirecting] = useState(false);

  const go = (action: () => Promise<ActionResult<{ url: string }>>) =>
    run(action, {
      onSuccess: (result) => {
        setRedirecting(true);
        window.location.assign(result.url);
      },
    });

  return { go, busy: pending || redirecting };
}

export function SubscribeButton({ planKey, planName, variant = "default" }: { planKey: string; planName: string; variant?: "default" | "outline" }) {
  const { go, busy } = useStripeRedirect();
  return (
    <Button variant={variant} disabled={busy} aria-busy={busy} onClick={() => go(() => startCheckoutAction(planKey))} aria-label={`Assinar o plano ${planName}`}>
      {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <CreditCard aria-hidden="true" />}
      {busy ? "Redirecionando…" : "Assinar"}
    </Button>
  );
}

export function PortalButton({ label = "Gerenciar assinatura", variant = "outline" }: { label?: string; variant?: "default" | "outline" }) {
  const { go, busy } = useStripeRedirect();
  return (
    <Button variant={variant} disabled={busy} aria-busy={busy} onClick={() => go(() => openPortalAction())}>
      {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <ExternalLink aria-hidden="true" />}
      {busy ? "Abrindo portal…" : label}
    </Button>
  );
}

/** Message for the `?checkout=` query Stripe returns with. */
export function CheckoutReturnBanner({ result }: { result: Exclude<CheckoutReturn, null> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (result === "cancelled") {
    return (
      <Alert tone="warning" title="Assinatura não concluída">
        Você saiu do pagamento antes de terminar. Nada foi cobrado; escolha um plano abaixo quando quiser.
      </Alert>
    );
  }

  return (
    <Alert tone="success" title="Pagamento recebido!">
      <p>Pode levar alguns segundos para a assinatura aparecer aqui (a confirmação chega do Stripe). Se o plano ainda não mudou, atualize.</p>
      <Button
        className="mt-2"
        size="sm"
        variant="outline"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await refreshBillingAction().catch(() => null);
            if (!result?.ok) toast.error(result?.error ?? "Não foi possível atualizar agora. Tente novamente.");
            router.refresh();
          })
        }
      >
        <RefreshCw aria-hidden="true" className={pending ? "animate-spin" : undefined} />
        Atualizar agora
      </Button>
    </Alert>
  );
}
