import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { TenantOption } from "@/app/admin/announcements/actions";
import { AnnouncementForm } from "@/components/admin/announcement-form";
import { PageHeader } from "@/components/ui/page-header";
import { admin } from "@/lib/api/admin";
import { isApiError } from "@/lib/api/errors";
import { planChoices } from "@/lib/domain/announcements";

export const metadata: Metadata = { title: "Editar comunicado" };

/** Names shown on the chips of the companies already chosen; past this many, the id stands in for the name. */
const NAMES_RESOLVED = 50;

async function tenantOptions(ids: string[]): Promise<TenantOption[]> {
  // The list endpoint matches an exact id too, and (unlike the profile) does not audit a "viewed" entry per company
  const found = await Promise.all(ids.slice(0, NAMES_RESOLVED).map((id) => admin.tenants({ q: id, limit: 1 }).then((page) => page.items.find((tenant) => tenant.id === id) ?? null).catch(() => null)));
  return ids.map((id, index) => {
    const tenant = found[index];
    return tenant ? { id, name: tenant.name, status: tenant.status, planName: tenant.planName } : { id, name: id, status: "active", planName: "" };
  });
}

export default async function AdminEditAnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [announcement, plans] = await Promise.all([
    admin.announcement(id).catch((error: unknown) => {
      if (isApiError(error) && (error.status === 404 || error.status === 400)) notFound();
      throw error;
    }),
    admin.plans(),
  ]);
  if (announcement.status !== "draft") redirect(`/admin/announcements/${announcement.id}`);
  const tenants = announcement.audience === "tenants" ? await tenantOptions(announcement.tenantIds) : [];

  return (
    <>
      <PageHeader title="Editar comunicado" back={{ href: `/admin/announcements/${announcement.id}`, label: announcement.subject }} description="Só rascunhos podem ser editados. Salvar não envia nada." />
      <AnnouncementForm announcement={announcement} plans={planChoices(plans.items)} initialTenants={tenants} />
    </>
  );
}
