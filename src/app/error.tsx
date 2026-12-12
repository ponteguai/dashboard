"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import * as Sentry from "@sentry/nextjs";
import { Button } from "@/components/ui/button";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // A new error instance means the retry failed again, which re-enables the button
  const [retried, setRetried] = useState<Error | null>(null);
  const retrying = retried === error;

  useEffect(() => {
    Sentry.captureException(error);
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-semibold">Algo deu errado</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Não foi possível concluir a operação. Tente novamente em instantes.
        {error.digest ? <span className="mt-2 block text-xs">Código: {error.digest}</span> : null}
      </p>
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
    </main>
  );
}
