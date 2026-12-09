import type { Metadata } from "next";
import { CustomerForm } from "@/components/customers/customer-form";
import { NoPermission } from "@/components/layout/no-permission";
import { PageHeader } from "@/components/ui/page-header";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Novo cliente" };

export default async function NewCustomerPage() {
  const session = await getSession();
  if (!session.can("customers:write")) return <NoPermission />;

  return (
    <>
      <PageHeader title="Novo cliente" back={{ href: "/customers", label: "Clientes" }} />
      <CustomerForm />
    </>
  );
}
