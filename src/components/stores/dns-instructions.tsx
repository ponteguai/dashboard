"use client";

import { CopyButton } from "@/components/ui/copy-button";
import type { DnsInstruction, StoreDomain } from "@/lib/api/types";
import { dnsSteps, purposeText } from "@/lib/domain/custom-domains";

function RecordsTable({ hostname, records }: { hostname: string; records: DnsInstruction[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <caption className="sr-only">Registros DNS para {hostname}</caption>
        <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2">Tipo</th>
            <th scope="col" className="px-3 py-2">Nome/Host</th>
            <th scope="col" className="px-3 py-2">Valor</th>
            <th scope="col" className="px-3 py-2">Para quê</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {records.map((record) => (
            <tr key={`${record.type}-${record.host}-${record.value}`}>
              <th scope="row" className="px-3 py-2 text-left font-mono text-xs font-semibold">{record.type}</th>
              <td className="px-3 py-2">
                <span className="flex items-center gap-2">
                  <code className="break-all text-xs">{record.host}</code>
                  <CopyButton value={record.host} ariaLabel={`Copiar nome/host do registro ${record.type}`} size="icon-sm" />
                </span>
              </td>
              <td className="px-3 py-2">
                <span className="flex items-center gap-2">
                  <code className="break-all text-xs">{record.value}</code>
                  <CopyButton value={record.value} ariaLabel={`Copiar valor do registro ${record.type}`} size="icon-sm" />
                </span>
              </td>
              <td className="px-3 py-2 text-xs text-muted-foreground">{purposeText(record.purpose)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The records the tenant creates at their DNS provider, grouped by purpose (ownership proof first, then the routing records). */
export function DnsRecords({ domain }: { domain: Pick<StoreDomain, "hostname" | "dnsInstructions"> }) {
  const steps = dnsSteps(domain);
  return (
    <div className="space-y-4">
      {steps.map((step) => (
        <section key={step.kind} className="space-y-2" aria-label={step.title}>
          <div>
            <h4 className="text-sm font-medium">{step.title}</h4>
            <p className="text-xs text-muted-foreground">{step.description}</p>
          </div>
          <RecordsTable hostname={domain.hostname} records={step.records} />
        </section>
      ))}
    </div>
  );
}
