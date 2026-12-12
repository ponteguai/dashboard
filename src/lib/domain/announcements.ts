import type { ActionFailure } from "@/lib/actions/result";
import type { AdminAnnouncement, AdminPlan, AnnouncementAudience, AnnouncementRecipientRoles, AnnouncementStatus } from "@/lib/api/types";
import { sortPlans } from "./plans";
import type { StatusMeta } from "./status";

/** Same limits as the API (`announcements/domain/announcement.ts`). */
export const ANNOUNCEMENT_SUBJECT_MIN = 3;
export const ANNOUNCEMENT_SUBJECT_MAX = 150;
export const ANNOUNCEMENT_BODY_MAX = 20_000;
export const ANNOUNCEMENT_MAX_PLANS = 20;
export const ANNOUNCEMENT_MAX_TENANTS = 500;

/** The last line of every announcement e-mail (written by the API). */
export const ANNOUNCEMENT_FOOTER = "Você recebe este aviso por ser responsável por uma loja na Ponteguai.";

export const ANNOUNCEMENT_STATUS: Record<AnnouncementStatus, StatusMeta> = {
  draft: { label: "Rascunho", tone: "neutral" },
  sending: { label: "Enviando", tone: "info" },
  sent: { label: "Enviado", tone: "success" },
  failed: { label: "Falhou", tone: "danger" },
};

export const announcementStatusMeta = (status: string): StatusMeta => ANNOUNCEMENT_STATUS[status as AnnouncementStatus] ?? { label: status, tone: "neutral" };

export const ANNOUNCEMENT_STATUS_FILTERS = [
  { value: "draft", label: "Rascunhos" },
  { value: "sending", label: "Enviando" },
  { value: "sent", label: "Enviados" },
  { value: "failed", label: "Com falha" },
] as const;

export const AUDIENCE_OPTIONS: ReadonlyArray<{ value: AnnouncementAudience; label: string; hint: string }> = [
  { value: "all_active", label: "Todas as empresas ativas", hint: "Empresas suspensas nunca recebem." },
  { value: "plan", label: "Por plano", hint: "Empresas cujo plano atual é um dos escolhidos." },
  { value: "tenants", label: "Empresas específicas", hint: `Até ${ANNOUNCEMENT_MAX_TENANTS} empresas.` },
];

export const RECIPIENT_ROLE_OPTIONS: ReadonlyArray<{ value: AnnouncementRecipientRoles; label: string }> = [
  { value: "owners", label: "Só os proprietários" },
  { value: "owners_admins", label: "Proprietários e administradores" },
];

/** "Todas as empresas ativas", "Plano Pro, Plus", "3 empresas" (+ "· com suspensas"). */
export function audienceText(announcement: Pick<AdminAnnouncement, "audience" | "planKeys" | "tenantIds" | "includeSuspended">, planNames: Record<string, string> = {}): string {
  const suspended = announcement.includeSuspended && announcement.audience !== "all_active" ? " · inclui suspensas" : "";
  if (announcement.audience === "plan") {
    const names = announcement.planKeys.map((key) => planNames[key] ?? key);
    return `${names.length === 1 ? "Plano" : "Planos"} ${names.join(", ")}${suspended}`;
  }
  if (announcement.audience === "tenants") {
    const count = announcement.tenantIds.length;
    return `${count} ${count === 1 ? "empresa" : "empresas"}${suspended}`;
  }
  return "Todas as empresas ativas";
}

export const recipientRolesText = (roles: AnnouncementRecipientRoles): string => (roles === "owners_admins" ? "proprietários e administradores" : "proprietários");

/** Share of the deliveries already finished (sent or failed), 0-100. */
export function deliveryProgress(counts: AdminAnnouncement["counts"]): number {
  if (counts.recipients === 0) return 0;
  return Math.min(100, Math.round(((counts.sent + counts.failed) / counts.recipients) * 100));
}

/** "12 e-mails para 10 empresas" (what the send confirmation states). */
export function audienceSizeText(size: { companies: number; emails: number }): string {
  const emails = `${size.emails} ${size.emails === 1 ? "e-mail" : "e-mails"}`;
  const companies = `${size.companies} ${size.companies === 1 ? "empresa" : "empresas"}`;
  return `${emails} para ${companies}`;
}

/** Comma-separated values of a hidden input (plan keys, tenant ids) -> unique, non-empty list. */
export function splitList(value: string | undefined): string[] {
  return [...new Set((value ?? "").split(/[\s,;]+/).map((item) => item.trim()).filter(Boolean))];
}

export interface PlanChoice {
  key: string;
  name: string;
  archived: boolean;
}

/** Plans of the audience selector, in list order (archived ones still have subscribers, so they stay choosable). */
export function planChoices(plans: ReadonlyArray<Pick<AdminPlan, "key" | "name" | "status" | "sortOrder">>): PlanChoice[] {
  return sortPlans(plans).map((plan) => ({ key: plan.key, name: plan.name, archived: plan.status === "archived" }));
}

/** API messages of the announcement routes in pt-BR, with the form field they belong to. First match wins. */
const ANNOUNCEMENT_MESSAGES: Array<[RegExp, (match: RegExpExecArray) => string, string?]> = [
  [/the audience changed: it now has (\d+) e-mail\(s\) in (\d+) company/i, (m) => `O público mudou: agora são ${m[1]} e-mail(s) em ${m[2]} empresa(s). Confira e confirme de novo.`],
  [/nobody would receive this announcement/i, () => "Ninguém receberia este comunicado: nenhuma empresa do público tem proprietário com e-mail."],
  [/the announcement is (sending|sent|failed)/i, () => "Este comunicado já foi enviado e não pode mais ser alterado."],
  [/planKeys: choose at least one plan/i, () => "Escolha pelo menos um plano.", "planKeys"],
  [/planKeys: unknown plan/i, () => "Algum plano escolhido não existe mais. Atualize a página.", "planKeys"],
  [/tenantIds: choose at least one company/i, () => "Escolha pelo menos uma empresa.", "tenantIds"],
  [/tenantIds: unknown company/i, () => "Alguma empresa escolhida não existe.", "tenantIds"],
  [/your account has no e-mail address/i, () => "Sua conta não tem e-mail para receber o teste."],
  [/the test e-mail could not be sent/i, () => "Nenhum provedor de e-mail aceitou o teste. Verifique a configuração de e-mail da plataforma."],
];

/** Rewrites a failed announcement action with a message that says what went wrong. */
export function explainAnnouncementFailure(failure: ActionFailure): ActionFailure {
  const text = failure.detail ?? "";
  for (const [pattern, build, field] of ANNOUNCEMENT_MESSAGES) {
    const match = pattern.exec(text);
    if (!match) continue;
    const message = build(match);
    return { ...failure, error: message, detail: undefined, fieldErrors: field ? { ...failure.fieldErrors, [field]: message } : failure.fieldErrors };
  }
  return failure;
}
