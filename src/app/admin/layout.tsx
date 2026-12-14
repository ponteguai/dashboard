import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata: Metadata = { title: { default: "Administração da plataforma", template: "%s · Administração" } };

/**
 * The platform back-office. Gated on the SERVER with the user's own bearer token and no tenant header: a non-admin gets
 * the plain 404 page (nothing reveals that /admin exists). Visually unlike the tenant dashboard on purpose.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();

  return <AdminShell>{children}</AdminShell>;
}
