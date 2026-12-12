import type { Metadata } from "next";
import { AnnouncementForm } from "@/components/admin/announcement-form";
import { PageHeader } from "@/components/ui/page-header";
import { admin } from "@/lib/api/admin";
import { planChoices } from "@/lib/domain/announcements";

export const metadata: Metadata = { title: "Novo comunicado" };

export default async function AdminNewAnnouncementPage() {
  const plans = planChoices((await admin.plans()).items);
  return (
    <>
      <PageHeader
        title="Novo comunicado"
        back={{ href: "/admin/announcements", label: "Comunicados" }}
        description="O comunicado é salvo como rascunho: nada é enviado até você confirmar o envio na próxima tela."
      />
      <AnnouncementForm plans={plans} />
    </>
  );
}
