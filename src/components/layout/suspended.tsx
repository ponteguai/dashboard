import Link from "next/link";
import { Ban, CreditCard } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format/date";

interface SuspendedScreenProps {
  tenantName: string;
  /** The platform admin's reason (plain text; React escapes it). */
  reason?: string | null;
  suspendedAt?: string | null;
  canManageBilling: boolean;
}

/** Replaces the page of a tenant suspended by the platform: every route but billing answers 403 `tenant_suspended`. */
export function SuspendedScreen({ tenantName, reason, suspendedAt, canManageBilling }: SuspendedScreenProps) {
  return (
    <Card className="mx-auto mt-8 max-w-xl border-amber-300">
      <CardContent className="space-y-4 p-6 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <Ban aria-hidden="true" className="size-6" />
        </span>
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">A conta “{tenantName}” está suspensa</h1>
          <p className="text-sm text-muted-foreground">
            A plataforma suspendeu esta empresa. Enquanto durar a suspensão, o painel fica bloqueado, as lojas e as páginas de pedido ficam fora do ar e os avisos por e-mail e o atendimento por IA ficam parados. Seus dados continuam guardados.
          </p>
        </div>
        {reason || suspendedAt ? (
          <dl className="space-y-1 rounded-md bg-secondary px-3 py-2 text-left text-sm">
            {suspendedAt ? (
              <div className="flex gap-2">
                <dt className="font-medium">Suspensa em:</dt>
                <dd>
                  <time dateTime={suspendedAt}>{formatDateTime(suspendedAt)}</time>
                </dd>
              </div>
            ) : null}
            {reason ? (
              <div className="flex gap-2">
                <dt className="font-medium">Motivo:</dt>
                <dd className="min-w-0 break-words">{reason}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        <p className="text-sm">
          Para reativar, fale com o suporte da plataforma e informe o nome da empresa. Se você participa de outra empresa, troque de empresa no menu do topo.
          {canManageBilling ? " Você ainda pode consultar a assinatura." : ""}
        </p>
        {canManageBilling ? (
          <Link href="/settings/billing" className={buttonVariants({ variant: "outline" })}>
            <CreditCard aria-hidden="true" />
            Ver assinatura
          </Link>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** Banner for the one page a suspended tenant can still open (billing). */
export function SuspendedBanner({ reason, suspendedAt }: { reason?: string | null; suspendedAt?: string | null }) {
  return (
    <div role="status" className="mb-6 flex gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <Ban aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <p>
        <span className="font-medium">Conta suspensa pela plataforma{suspendedAt ? ` em ${formatDateTime(suspendedAt)}` : ""}.</span>
        {reason ? <span className="break-words"> Motivo: {reason}.</span> : null} Só esta página (assinatura) continua disponível. Fale com o suporte para reativar a empresa.
      </p>
    </div>
  );
}
