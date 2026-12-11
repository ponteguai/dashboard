"use client";

import { useState } from "react";
import { Archive, ArchiveRestore } from "lucide-react";
import { setPlanArchivedAction } from "@/app/admin/plans/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useRunAction } from "@/hooks/use-run-action";
import type { AdminPlan } from "@/lib/api/types";

/** Archive / reactivate a paid plan (never shown for the default plan). Nothing is ever deleted. */
export function PlanArchiveCard({ plan }: { plan: Pick<AdminPlan, "id" | "name" | "status" | "subscribers"> }) {
  const archived = plan.status === "archived";
  const { run, pending } = useRunAction();
  const [confirming, setConfirming] = useState(false);
  const subscribers = plan.subscribers ?? 0;

  return (
    <Card>
      <CardHeader className="sm:flex-col sm:items-start">
        <CardTitle>{archived ? "Reativar" : "Arquivar"}</CardTitle>
        <CardDescription>
          {archived
            ? "Este plano está arquivado: não aparece para novas assinaturas, mas continua valendo para quem já assina."
            : "Um plano arquivado não pode ser escolhido por novos assinantes, mas continua valendo (taxa, limites e preço) para quem já assina. Planos nunca são excluídos."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" onClick={() => setConfirming(true)} disabled={pending}>
          {archived ? <ArchiveRestore aria-hidden="true" /> : <Archive aria-hidden="true" />}
          {archived ? "Reativar plano" : "Arquivar plano"}
        </Button>
      </CardContent>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={archived ? `Reativar o plano ${plan.name}?` : `Arquivar o plano ${plan.name}?`}
        description={
          archived
            ? "O plano volta a aparecer para as empresas e pode ser assinado de novo."
            : `Novas empresas não poderão escolher este plano. ${
                subscribers === 0 ? "Nenhuma empresa assina este plano agora." : subscribers === 1 ? "O assinante atual continua nele, com a mesma taxa, limites e preço." : `Os ${subscribers} assinantes atuais continuam nele, com a mesma taxa, limites e preço.`
              } Dá para reativar depois.`
        }
        confirmLabel={archived ? "Reativar plano" : "Arquivar plano"}
        pending={pending}
        onConfirm={() => run(() => setPlanArchivedAction(plan.id, !archived), { onSuccess: () => setConfirming(false) })}
      />
    </Card>
  );
}
