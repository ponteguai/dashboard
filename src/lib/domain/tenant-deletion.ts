import type { AdminTenantDeletion, TenantDeletionStep } from "@/lib/api/types";
import type { StatusMeta } from "./status";

/** What each step of a company deletion does, in the order the API runs them. */
export const DELETION_STEP_LABELS: Record<TenantDeletionStep, string> = {
  billing: "Cancelar a assinatura no Stripe e cobrar a taxa final",
  secrets: "Apagar credenciais de pagamento e tokens do WhatsApp",
  whatsapp: "Apagar as instâncias de WhatsApp",
  domains: "Remover os domínios próprios",
  storage: "Apagar imagens e logos enviados",
  data: "Apagar todos os dados e o histórico da empresa",
};

export const DELETION_STATUS: Record<AdminTenantDeletion["status"], StatusMeta> = {
  running: { label: "Excluindo", tone: "warning" },
  failed: { label: "Exclusão interrompida", tone: "danger" },
  completed: { label: "Excluída", tone: "neutral" },
};

export const deletionStatusMeta = (status: string): StatusMeta => DELETION_STATUS[status as AdminTenantDeletion["status"]] ?? { label: status, tone: "neutral" };

/** The admin must retype the company's exact name (surrounding spaces ignored, case and accents count). */
export function confirmationMatches(typed: string, tenantName: string): boolean {
  const value = typed.trim();
  return value.length > 0 && value === tenantName.trim();
}

/** Steps done out of the total, and 0-100 for a progress bar. */
export function deletionProgress(deletion: Pick<AdminTenantDeletion, "steps">): { done: number; total: number; percent: number } {
  const total = deletion.steps.length;
  const done = deletion.steps.filter((step) => step.done).length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/** The step being run (or that failed): the first one not done yet. */
export function currentDeletionStep(deletion: Pick<AdminTenantDeletion, "steps" | "status">): TenantDeletionStep | null {
  if (deletion.status === "completed") return null;
  return deletion.steps.find((step) => !step.done)?.key ?? null;
}

/** Poll every 3 s while a deletion runs, for at most 10 minutes (the page can be reloaded after that). */
export const DELETION_POLL_INTERVAL_MS = 3000;
export const DELETION_POLL_TIMEOUT_MS = 600_000;
