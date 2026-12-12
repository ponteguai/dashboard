"use client";

import { Activity } from "lucide-react";
import { checkIntegrationAction } from "@/app/admin/health/actions";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/hooks/use-run-action";

/** Runs the live check of an integration (once a minute at most; the language model one is a tiny paid call). */
export function CheckIntegrationButton({ integration, label, paid }: { integration: "llm" | "evolution"; label: string; paid: boolean }) {
  const { run, pending } = useRunAction();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => checkIntegrationAction(integration))} title={paid ? "Faz uma chamada mínima (paga) ao modelo" : undefined}>
      <Activity aria-hidden="true" className={pending ? "animate-pulse" : undefined} />
      Testar agora
      <span className="sr-only"> {label}</span>
    </Button>
  );
}
