"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, ChartColumn, CreditCard, History, Home, MessageCircle, MessagesSquare, Package, Plug, Radio, Sparkles, Star, Store, Tag, Users, UsersRound, type LucideIcon } from "lucide-react";
import { badgeLabel, isActivePath, visibleNav, type NavBadges, type NavFlags, type NavIcon } from "@/lib/nav/items";
import type { Role } from "@/lib/api/types";
import { LinkPending } from "@/components/ui/link-pending";
import { cn } from "@/lib/utils";

const ICONS: Record<NavIcon, LucideIcon> = {
  home: Home,
  orders: Package,
  products: Tag,
  customers: Users,
  reviews: Star,
  stores: Store,
  analytics: ChartColumn,  team: UsersRound,
  billing: CreditCard,
  channels: Radio,
  agents: Bot,
  conversations: MessagesSquare,
  requests: MessageCircle,
  activity: History,
  ai: Sparkles,
  connect: Plug,
};

interface SidebarNavProps {
  role: Role;
  /** Pending counters shown next to some entries. */
  badges?: NavBadges;
  /** Entries that depend on company state (e.g. "Conectar IA" only while AI access is on). */
  flags?: NavFlags;
  /** Called after a link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
}

export function SidebarNav({ role, badges = {}, flags = {}, onNavigate }: SidebarNavProps) {
  const pathname = usePathname();
  const groups = visibleNav(role, flags);

  return (
    <nav aria-label="Navegação principal" className="space-y-5">
      {groups.map((group, index) => (
        <div key={group.label ?? index} className="space-y-1">
          {group.label ? <p className="px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.label}</p> : null}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActivePath(pathname, item.href);
              const count = item.badge ? badgeLabel(badges[item.badge]) : null;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active ? "bg-primary-light text-primary-dark" : "text-secondary-foreground hover:bg-secondary",
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    <LinkPending className="size-3.5 shrink-0 animate-spin" />
                    {count ? (
                      <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[0.6875rem] font-semibold leading-5 text-primary-foreground">
                        {count}
                        <span className="sr-only"> pendentes</span>
                      </span>
                    ) : null}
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
