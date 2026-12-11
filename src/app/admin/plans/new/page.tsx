import type { Metadata } from "next";
import { PlanForm } from "@/components/admin/plan-form";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Novo plano" };

export default function AdminNewPlanPage() {
  return (
    <>
      <PageHeader
        title="Novo plano"
        back={{ href: "/admin/plans", label: "Planos" }}
        description="O plano é criado no Stripe (produto e preço mensal em BRL) e fica disponível para novas assinaturas."
      />
      <PlanForm />
    </>
  );
}
