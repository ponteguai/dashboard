"use client";

import { useEffect, useState } from "react";
import * as Sentry from "@sentry/nextjs";
import "./globals.css";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // A new error instance means the retry failed again, which re-enables the button
  const [retried, setRetried] = useState<Error | null>(null);
  const retrying = retried === error;

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="pt-BR">
      <body>
        <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
          <h1 className="text-xl font-semibold">Algo deu errado</h1>
          <p className="max-w-md text-sm text-muted-foreground">Ocorreu um erro inesperado. Tente novamente.</p>
          <button
            type="button"
            disabled={retrying}
            aria-busy={retrying}
            onClick={() => {
              setRetried(error);
              reset();
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {retrying ? <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
            {retrying ? "Tentando…" : "Tentar novamente"}
          </button>
        </main>
      </body>
    </html>
  );
}
