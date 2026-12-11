import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlanArchiveCard } from "@/components/admin/plan-archive-card";
import { PlanForm } from "@/components/admin/plan-form";
import { PlanPriceCard } from "@/components/admin/plan-price-card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { admin } from "@/lib/api/admin";
import { isApiError } from "@/lib/api/errors";
import { planStatusMeta } from "@/lib/domain/plans";

export const metadata: Metadata = { title: "Plano" };

export default async function AdminPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const plan = await admin.plan(id).catch((error: unknown) => {
    if (isApiError(error) && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  });
  const status = planStatusMeta(plan);
  const subscribers = plan.subscribers === null ? null : plan.subscribers === 1 ? "1 assinante" : `${plan.subscribers} assinantes`;

  return (
    <>
      <PageHeader
        title={plan.name}
        back={{ href: "/admin/plans", label: "Planos" }}
        meta={<Badge tone={status.tone}>{status.label}</Badge>}
        description={
          <>
            Chave <code>{plan.key}</code>
            {subscribers ? ` · ${subscribers}` : ""}
          </>
        }
      />

      {plan.isDefault ? (
        <Alert tone="info" title="Plano padrão" className="mb-6">
          Vale para todas as empresas sem assinatura paga (inclusive depois de um teste ou de um cancelamento). Restringir os limites afeta essas empresas imediatamente: só
          novas adições são bloqueadas, nada é apagado. Ele não tem preço, nem período de teste, e não pode ser arquivado. Como não há fatura sem assinatura, a taxa deste plano
          não é cobrada.
        </Alert>
      ) : null}
      {plan.status === "archived" ? (
        <Alert tone="warning" title="Plano arquivado" className="mb-6">
          Não aparece para novas assinaturas, mas continua valendo para quem já assina.
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className={plan.isDefault ? "lg:col-span-3" : "lg:col-span-2"}>
          <PlanForm plan={plan} />
        </div>
        {plan.isDefault ? null : (
          <div className="space-y-6">
            <PlanPriceCard plan={plan} />
            <PlanArchiveCard plan={plan} />
          </div>
        )}
      </div>
    </>
  );
}
