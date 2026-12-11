import type { Metadata } from "next";
import Link from "next/link";
import { Layers, Plus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { admin } from "@/lib/api/admin";
import type { AdminPlan } from "@/lib/api/types";
import { feePercent } from "@/lib/domain/billing";
import { currentPriceOf, limitText, PLAN_LIMIT_FIELDS, planStatusMeta, sortPlans } from "@/lib/domain/plans";
import { formatBRL } from "@/lib/format/money";

export const metadata: Metadata = { title: "Planos" };

export default async function AdminPlansPage() {
  const plans = sortPlans((await admin.plans()).items);

  const columns: Column<AdminPlan>[] = [
    {
      key: "plan",
      header: "Plano",
      cell: (plan) => (
        <div>
          <Link href={`/admin/plans/${plan.id}`} className="font-medium text-primary hover:underline">
            {plan.name}
          </Link>
          <code className="block text-xs text-muted-foreground">{plan.key}</code>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (plan) => {
        const meta = planStatusMeta(plan);
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: "price",
      header: "Preço mensal",
      align: "right",
      cell: (plan) => {
        const price = currentPriceOf(plan);
        return <span className="whitespace-nowrap">{price ? formatBRL(price.amountCents) : "—"}</span>;
      },
    },
    { key: "fee", header: "Taxa", align: "right", cell: (plan) => feePercent(plan.feeBps) },
    {
      key: "limits",
      header: "Limites",
      hideOnMobile: true,
      cell: (plan) => (
        <ul className="text-xs text-muted-foreground">
          {PLAN_LIMIT_FIELDS.map((field) => (
            <li key={field.key}>
              {field.short}: <span className="text-foreground">{limitText(plan.limits[field.key])}</span>
            </li>
          ))}
        </ul>
      ),
    },
    { key: "trial", header: "Teste", hideOnMobile: true, cell: (plan) => (plan.trialDays > 0 ? `${plan.trialDays} ${plan.trialDays === 1 ? "dia" : "dias"}` : "—") },
    { key: "subscribers", header: "Assinantes", align: "right", cell: (plan) => (plan.subscribers === null ? "—" : plan.subscribers) },
  ];

  return (
    <>
      <PageHeader
        title="Planos"
        description="Planos de assinatura das empresas: preço mensal, taxa sobre o faturamento e limites."
        actions={
          <Button asChild>
            <Link href="/admin/plans/new">
              <Plus aria-hidden="true" />
              Novo plano
            </Link>
          </Button>
        }
      />
      <Alert tone="info" className="mb-4">
        O plano <strong>Padrão</strong> vale para as empresas sem assinatura paga e não tem preço. Planos arquivados não aparecem para novas assinaturas, mas continuam valendo
        para quem já assina. Assinantes contam assinaturas em teste, ativas ou com pagamento em atraso.
      </Alert>
      <Card>
        <DataTable
          caption="Planos"
          columns={columns}
          rows={plans}
          rowKey={(plan) => plan.id}
          empty={<EmptyState icon={<Layers aria-hidden="true" />} title="Nenhum plano cadastrado" />}
        />
      </Card>
    </>
  );
}
