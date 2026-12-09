"use client";

import { useRunAction } from "@/hooks/use-run-action";
import { selectTenantAction } from "@/app/(dashboard)/actions";
import { Select } from "@/components/ui/input";
import type { UserTenant } from "@/lib/api/types";
import { ROLE_LABELS } from "@/lib/auth/permissions";

interface TenantSwitcherProps {
  tenants: UserTenant[];
  activeTenantId: string;
}

/** Company selector. With a single company it only shows its name. */
export function TenantSwitcher({ tenants, activeTenantId }: TenantSwitcherProps) {
  const { run, pending } = useRunAction();
  const active = tenants.find((tenant) => tenant.tenantId === activeTenantId);

  if (tenants.length <= 1) {
    return (
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-medium">{active?.tenantName}</p>
        {active ? <p className="text-xs text-muted-foreground">{ROLE_LABELS[active.role]}</p> : null}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <label htmlFor="tenant-switcher" className="sr-only">
        Empresa ativa
      </label>
      <Select
        id="tenant-switcher"
        value={activeTenantId}
        disabled={pending}
        className="h-9 max-w-56"
        onChange={(event) => {
          const next = event.target.value;
          run(() => selectTenantAction(next), { successMessage: "Empresa alterada." });
        }}
      >
        {tenants.map((tenant) => (
          <option key={tenant.tenantId} value={tenant.tenantId}>
            {tenant.tenantName} · {ROLE_LABELS[tenant.role]}
          </option>
        ))}
      </Select>
    </div>
  );
}
