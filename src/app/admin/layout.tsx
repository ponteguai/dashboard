import type { Metadata } from "next";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { ShieldCheck } from "lucide-react";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminSearchBox } from "@/components/admin/admin-search-box";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata: Metadata = { title: { default: "Administração da plataforma", template: "%s · Administração" } };

/**
 * The platform back-office. Gated on the SERVER with the user's own bearer token and no tenant header: a non-admin gets
 * the plain 404 page (nothing reveals that /admin exists). Visually unlike the tenant dashboard on purpose.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[60] focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow">
        Pular para o conteúdo
      </a>
      <header className="shrink-0 border-t-4 border-amber-500 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <ShieldCheck aria-hidden="true" className="size-5 text-amber-400" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Administração da plataforma</p>
            <p className="text-xs text-slate-300">Área restrita. Aqui não existe empresa selecionada: nada age dentro de uma empresa e não há acesso em nome dela.</p>
          </div>
          <AdminSearchBox />
          <Link href="/" className="rounded-md border border-slate-600 px-3 py-1.5 text-sm hover:bg-slate-800">
            Voltar ao painel
          </Link>
          <UserButton />
        </div>
        <div className="mx-auto max-w-6xl px-4">
          <AdminNav />
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <main id="conteudo" className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
