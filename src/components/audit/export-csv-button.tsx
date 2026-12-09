"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { exportFileName } from "@/lib/domain/audit";

/** Same-origin download of the CSV: the route handler adds the bearer on the server, so no token reaches the browser. */
export function ExportCsvButton({ href }: { href: string }) {
  const [state, setState] = useState<{ status: "idle" | "loading" | "done" | "error"; truncated?: boolean; message?: string }>({ status: "idle" });

  async function download() {
    setState({ status: "loading" });
    try {
      const response = await fetch(href, { headers: { Accept: "text/csv" }, cache: "no-store" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setState({ status: "error", message: body?.error ?? "Não foi possível exportar. Tente novamente." });
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = exportFileName();
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setState({ status: "done", truncated: response.headers.get("x-export-truncated") === "true" });
    } catch {
      setState({ status: "error", message: "Falha de conexão ao exportar. Tente novamente." });
    }
  }

  return (
    <div className="space-y-2">
      <Button variant="outline" onClick={() => void download()} disabled={state.status === "loading"}>
        {state.status === "loading" ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}
        {state.status === "loading" ? "Gerando CSV…" : "Exportar CSV"}
      </Button>
      <div aria-live="polite" className="space-y-2">
        {state.status === "done" && state.truncated ? (
          <Alert tone="warning" title="Exportação incompleta">
            A planilha tem só as 10.000 linhas mais recentes e há mais registros com esses filtros. Reduza o período ou refine os filtros e exporte de novo.
          </Alert>
        ) : null}
        {state.status === "done" && !state.truncated ? <p className="text-xs text-muted-foreground">Arquivo gerado. A própria exportação fica registrada na atividade.</p> : null}
        {state.status === "error" ? <Alert tone="danger">{state.message}</Alert> : null}
      </div>
    </div>
  );
}
