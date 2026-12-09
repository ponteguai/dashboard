"use client";

import { RotateCw } from "lucide-react";
import { retryAiJobAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/hooks/use-run-action";

/** Re-queues a dead/failed AI job. The API answers 409 when the conversation already has a queued job. */
export function RetryAiJobButton({ jobId }: { jobId: string }) {
  const { run, pending } = useRunAction();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => retryAiJobAction(jobId))}>
      <RotateCw aria-hidden="true" className={pending ? "animate-spin" : undefined} />
      Tentar de novo
      <span className="sr-only"> a tarefa {jobId.slice(0, 8)}</span>
    </Button>
  );
}
