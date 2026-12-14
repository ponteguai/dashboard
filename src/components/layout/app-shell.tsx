"use client";

import * as React from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { UserButton } from "@clerk/nextjs";
import { Menu, Plus, ShieldCheck, Store, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarNav } from "./sidebar-nav";
import { LinkPending } from "@/components/ui/link-pending";
import { LegalLinks } from "./legal-links";
import { TenantSwitcher } from "./tenant-switcher";
import type { Role, UserTenant } from "@/lib/api/types";
import type { NavBadges, NavFlags } from "@/lib/nav/items";

interface AppShellProps {
  role: Role;
  tenants: UserTenant[];
  activeTenantId: string;
  badges?: NavBadges;
  flags?: NavFlags;
  /** The signed-in user is a platform admin: shows the (visually distinct) link to `/admin`. */
  platformAdmin?: boolean;
  children: React.ReactNode;
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-primary-dark">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Store aria-hidden="true" className="size-4" />
      </span>
      Painel
    </Link>
  );
}

function AdminLink() {
  return (
    <Link href="/admin" className="flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800">
      <ShieldCheck aria-hidden="true" className="size-4" />
      Administração da plataforma
      <LinkPending className="ml-auto size-4 animate-spin" />
    </Link>
  );
}

function NewCompanyLink() {
  return (
    <Link href="/onboarding" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground">
      <Plus aria-hidden="true" className="size-4" />
      Nova empresa
      <LinkPending className="ml-auto size-4 animate-spin" />
    </Link>
  );
}

/** Responsive frame: fixed sidebar on desktop, drawer on phones, header with company switcher and the Clerk user menu. */
export function AppShell({ role, tenants, activeTenantId, badges, flags, platformAdmin = false, children }: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  return (
    <div className="h-dvh overflow-hidden lg:grid lg:grid-cols-[16rem_1fr]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[60] focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow">
        Pular para o conteúdo
      </a>

      <aside className="hidden h-dvh border-r border-border bg-card lg:flex lg:flex-col" aria-label="Menu lateral">
        <div className="flex h-16 items-center px-5">
          <Brand />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-2">
          <SidebarNav role={role} badges={badges} flags={flags} />
        </div>
        <div className="space-y-1 border-t border-border p-3">
          {platformAdmin ? <AdminLink /> : null}
          <NewCompanyLink />
          <LegalLinks className="px-3 pt-2" />
        </div>
      </aside>

      <div className="flex h-dvh min-w-0 flex-col">
        <header className="z-30 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-4 sm:px-6">
          <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
            <DialogPrimitive.Trigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menu">
                <Menu aria-hidden="true" />
              </Button>
            </DialogPrimitive.Trigger>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/40 lg:hidden" />
              <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-card shadow-xl [animation:drawer-in_0.2s_ease-out] focus:outline-none lg:hidden">
                <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
                <DialogPrimitive.Description className="sr-only">Navegação entre as seções do painel</DialogPrimitive.Description>
                <div className="flex h-16 items-center justify-between px-5">
                  <Brand />
                  <DialogPrimitive.Close asChild>
                    <Button variant="ghost" size="icon-sm" aria-label="Fechar menu">
                      <X aria-hidden="true" />
                    </Button>
                  </DialogPrimitive.Close>
                </div>
                <div className="flex-1 overflow-y-auto px-3 py-2">
                  <SidebarNav role={role} badges={badges} flags={flags} onNavigate={() => setDrawerOpen(false)} />
                </div>
                <div className="space-y-1 border-t border-border p-3" onClick={() => setDrawerOpen(false)}>
                  {platformAdmin ? <AdminLink /> : null}
                  <NewCompanyLink />
                  <LegalLinks className="px-3 pt-2" />
                </div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>

          <div className="lg:hidden">
            <Brand />
          </div>

          <div className="ml-auto flex min-w-0 items-center gap-3">
            <TenantSwitcher tenants={tenants} activeTenantId={activeTenantId} />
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
