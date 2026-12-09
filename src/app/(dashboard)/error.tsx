"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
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
      action={<Button onClick={reset}>Tentar novamente</Button>}
    />
  );
}
