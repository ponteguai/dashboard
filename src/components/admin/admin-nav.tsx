"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Globe, HeartPulse, LayoutDashboard, Layers, Megaphone, Percent, Radio, ScrollText, Sparkles, Undo2, Workflow, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { LinkPending } from "@/components/ui/link-pending";

interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

interface AdminNavGroup {
  label?: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  { items: [{ href: "/admin", label: "Visão geral", icon: LayoutDashboard }] },
  {
    label: "Empresas",
    items: [
      { href: "/admin/tenants", label: "Empresas", icon: Building2 },
      { href: "/admin/domains", label: "Domínios", icon: Globe },
      { href: "/admin/announcements", label: "Comunicados", icon: Megaphone },
    ],
  },
  {
    label: "WhatsApp e IA",
    items: [
      { href: "/admin/ai-jobs", label: "Tarefas de IA", icon: Workflow },
      { href: "/admin/channels", label: "Canais de WhatsApp", icon: Radio },
      { href: "/admin/ai-usage", label: "Uso de IA", icon: Sparkles },
    ],
  },
  {
    label: "Financeiro",
    items: [
      { href: "/admin/plans", label: "Planos", icon: Layers },
      { href: "/admin/billing", label: "Taxas de cobrança", icon: Percent },
      { href: "/admin/refunds", label: "Reembolsos pendentes", icon: Undo2 },
    ],
  },
  {
    label: "Operação",
    items: [
      { href: "/admin/health", label: "Saúde da plataforma", icon: HeartPulse },
      { href: "/admin/audit", label: "Auditoria", icon: ScrollText },
    ],
  },
];

/** `/admin` is exact, the other sections also match their sub-routes. */
export function isAdminActive(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Section links of the back-office sidebar (grouped; on phones it lives in the drawer, `onNavigate` closes it). */
export function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Seções da administração" className="space-y-5">
      {ADMIN_NAV_GROUPS.map((group, index) => (
        <div key={group.label ?? index} className="space-y-1">
          {group.label ? <p className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{group.label}</p> : null}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isAdminActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active ? "bg-amber-500/15 text-amber-300" : "text-slate-200 hover:bg-slate-800 hover:text-white",
                    )}
                  >
                    <item.icon aria-hidden="true" className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    <LinkPending className="size-3.5 shrink-0 animate-spin" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
