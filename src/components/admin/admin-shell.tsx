"use client";

import * as React from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { UserButton } from "@clerk/nextjs";
import { ArrowLeft, Menu, ShieldCheck, X } from "lucide-react";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminSearchBox } from "@/components/admin/admin-search-box";
import { Button } from "@/components/ui/button";
import { LinkPending } from "@/components/ui/link-pending";

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2 font-semibold tracking-tight text-white">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-900">
        <ShieldCheck aria-hidden="true" className="size-4" />
      </span>
      <span className="leading-tight">Administração da plataforma</span>
    </Link>
  );
}

function SidebarFooter() {
  return (
    <div className="space-y-3 border-t border-slate-700 p-3">
      <p className="px-3 text-xs text-slate-400">Área restrita. Aqui não existe empresa selecionada: nada age dentro de uma empresa e não há acesso em nome dela.</p>
      <Link href="/" className="flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm font-medium text-slate-100 hover:bg-slate-800">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Voltar ao painel
        <LinkPending className="ml-auto size-4 animate-spin" />
      </Link>
    </div>
  );
}

/** Frame of the back-office: dark sidebar on desktop (visually unlike the tenant dashboard on purpose), drawer on phones. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  return (
    <div className="h-dvh overflow-hidden bg-background lg:grid lg:grid-cols-[16rem_1fr]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[60] focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow">
        Pular para o conteúdo
      </a>

      <aside className="hidden h-dvh border-t-4 border-amber-500 bg-slate-900 text-white lg:flex lg:flex-col" aria-label="Menu lateral da administração">
        <div className="flex min-h-16 items-center px-5 py-3">
          <Brand />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-2">
          <AdminNav />
        </div>
        <SidebarFooter />
      </aside>

      <div className="flex h-dvh min-w-0 flex-col">
        <header className="z-30 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-4 sm:px-6">
          <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
            <DialogPrimitive.Trigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menu da administração">
                <Menu aria-hidden="true" />
              </Button>
            </DialogPrimitive.Trigger>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/40 lg:hidden" />
              <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-t-4 border-amber-500 bg-slate-900 text-white shadow-xl [animation:drawer-in_0.2s_ease-out] focus:outline-none lg:hidden">
                <DialogPrimitive.Title className="sr-only">Menu da administração</DialogPrimitive.Title>
                <DialogPrimitive.Description className="sr-only">Navegação entre as seções da administração da plataforma</DialogPrimitive.Description>
                <div className="flex min-h-16 items-center justify-between gap-2 px-5 py-3">
                  <Brand />
                  <DialogPrimitive.Close asChild>
                    <Button variant="ghost" size="icon-sm" aria-label="Fechar menu" className="text-slate-200 hover:bg-slate-800 hover:text-white">
                      <X aria-hidden="true" />
                    </Button>
                  </DialogPrimitive.Close>
                </div>
                <div className="flex-1 overflow-y-auto px-3 py-2">
                  <AdminNav onNavigate={() => setDrawerOpen(false)} />
                </div>
                <div onClick={() => setDrawerOpen(false)}>
                  <SidebarFooter />
                </div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>

          <div className="ml-auto flex min-w-0 items-center gap-3">
            <AdminSearchBox />
            <UserButton />
          </div>
        </header>

        {/* Only this area scrolls: the sidebar and the header stay where they are */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <main id="conteudo" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
