"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-semibold">Algo deu errado</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Não foi possível concluir a operação. Tente novamente em instantes.
        {error.digest ? <span className="mt-2 block text-xs">Código: {error.digest}</span> : null}
      </p>
      <Button onClick={reset}>Tentar novamente</Button>
    </main>
  );
}
