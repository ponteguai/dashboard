"use client";

import "./globals.css";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body>
        <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
          <h1 className="text-xl font-semibold">Algo deu errado</h1>
          <p className="max-w-md text-sm text-muted-foreground">Ocorreu um erro inesperado. Tente novamente.</p>
          <button type="button" onClick={reset} className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
            Tentar novamente
          </button>
        </main>
      </body>
    </html>
  );
}
