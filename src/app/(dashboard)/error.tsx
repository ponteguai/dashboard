"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import * as Sentry from "@sentry/nextjs";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // A new error instance means the retry failed again, which re-enables the button
  const [retried, setRetried] = useState<Error | null>(null);
  const retrying = retried === error;

  useEffect(() => {
    Sentry.captureException(error);
    console.error(error);
  }, [error]);

  return (
    <EmptyState
      icon={<AlertTriangle aria-hidden="true" />}
      title="Não foi possível carregar esta página"
      description={
        <>
          Houve um problema ao buscar os dados. Tente novamente; se continuar, verifique sua conexão ou entre em contato com o suporte.
          {error.digest ? <span className="mt-2 block text-xs">Código: {error.digest}</span> : null}
        </>
      }
      action={
        <Button
          disabled={retrying}
          aria-busy={retrying}
          onClick={() => {
            setRetried(error);
            reset();
          }}
        >
          {retrying ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
          {retrying ? "Tentando…" : "Tentar novamente"}
        </Button>
      }
    />
  );
}
