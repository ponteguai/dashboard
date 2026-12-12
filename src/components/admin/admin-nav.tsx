"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { LinkPending } from "@/components/ui/link-pending";

const ITEMS = [
  { href: "/admin", label: "Visão geral" },
  { href: "/admin/tenants", label: "Empresas" },
  { href: "/admin/audit", label: "Auditoria" },
  { href: "/admin/ai-jobs", label: "Tarefas de IA" },
  { href: "/admin/channels", label: "Canais de WhatsApp" },
  { href: "/admin/ai-usage", label: "Uso de IA" },
  { href: "/admin/refunds", label: "Reembolsos pendentes" },
  { href: "/admin/domains", label: "Domínios" },
  { href: "/admin/billing", label: "Taxas de cobrança" },
  { href: "/admin/plans", label: "Planos" },
  { href: "/admin/announcements", label: "Comunicados" },
  { href: "/admin/health", label: "Saúde da plataforma" },
] as const;

/** Section tabs of the back-office (`/admin` is exact, the others match their sub-routes). */
export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Seções da administração" className="-mb-px flex gap-1 overflow-x-auto">
      {ITEMS.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-2 whitespace-nowrap rounded-t-md px-3 py-2 text-sm font-medium transition-colors", active ? "bg-background text-foreground" : "text-slate-300 hover:bg-slate-800 hover:text-white")}
          >
            {item.label}
            <LinkPending className="size-3 animate-spin" />
          </Link>
        );
      })}
    </nav>
  );
}
