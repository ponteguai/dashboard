import type { DnsInstruction, StoreDomain } from "@/lib/api/types";

/** After this long without becoming active, the panel suggests the usual causes (see `pendingHints`). */
export const PENDING_LONG_MS = 60 * 60 * 1000;

/** Public suffixes with two labels that people commonly use here: `loja.com.br` is an apex, `www.loja.com.br` is not. */
const TWO_LABEL_SUFFIXES = new Set([
  "com.br", "net.br", "org.br", "gov.br", "edu.br", "art.br", "blog.br", "eco.br", "emp.br", "eng.br", "far.br", "ind.br", "inf.br", "mil.br", "tur.br", "tv.br",
  "com.py", "com.ar", "com.uy", "com.pe", "com.co", "com.mx", "com.bo", "com.ve", "co.uk", "org.uk", "com.au", "co.nz", "co.za", "com.pt",
]);

/**
 * A heuristic for "is this the root of a registered domain" (`exemplo.com.br`) as opposed to a subdomain (`www.exemplo.com.br`).
 * It only chooses which explanation to show: the records themselves always come from the API.
 */
export function isApexHostname(hostname: string): boolean {
  const labels = hostname.trim().toLowerCase().replace(/\.$/, "").split(".").filter(Boolean);
  if (labels.length < 2) return false;
  const suffixLength = TWO_LABEL_SUFFIXES.has(labels.slice(-2).join(".")) ? 2 : 1;
  return labels.length === suffixLength + 1;
}

export interface DnsStep {
  /** `ownership`: the TXT challenge; `routing`: the CNAME/A records that point the domain to the store. */
  kind: "ownership" | "routing";
  title: string;
  description: string;
  records: DnsInstruction[];
}

/** Groups the records into steps: the ownership proof (TXT) first, then the routing records. Empty groups are omitted. */
export function dnsSteps(domain: Pick<StoreDomain, "hostname" | "dnsInstructions">): DnsStep[] {
  const ownership = domain.dnsInstructions.filter((record) => record.type === "TXT");
  const routing = domain.dnsInstructions.filter((record) => record.type !== "TXT");
  const steps: DnsStep[] = [];
  if (ownership.length > 0) {
    steps.push({
      kind: "ownership",
      title: "Confirme que o domínio é seu",
      description: "Este endereço já está em uso em outra conta da hospedagem. Crie o registro TXT abaixo para provar que ele é seu; depois de ativo, ele pode ser removido.",
      records: ownership,
    });
  }
  if (routing.length > 0) {
    const apex = isApexHostname(domain.hostname);
    steps.push({
      kind: "routing",
      title: "Aponte o domínio para a loja",
      description: apex
        ? `${domain.hostname} é um domínio raiz: crie o registro A abaixo. Se o seu provedor de DNS oferece CNAME na raiz (“CNAME flattening”, “ALIAS” ou “ANAME”), também funciona.`
        : `${domain.hostname} é um subdomínio: crie o registro CNAME abaixo.`,
      records: routing,
    });
  }
  return steps;
}

/** A hint about the two shapes of domain, shown next to the form that adds one. */
export const DOMAIN_KIND_HELP = {
  subdomain: "Um subdomínio como www.exemplo.com.br ou loja.exemplo.com.br é o mais simples: basta um registro CNAME.",
  apex: "Um domínio raiz (exemplo.com.br, sem nada antes) precisa de um registro A, ou de um provedor de DNS com “CNAME flattening”/ALIAS. Se não tiver certeza, use o www.",
} as const;

/** True when a pending domain has been waiting longer than `PENDING_LONG_MS` since it was added. */
export function isPendingForLong(domain: Pick<StoreDomain, "status" | "createdAt">, nowMs: number): boolean {
  if (domain.status !== "pending") return false;
  const created = Date.parse(domain.createdAt);
  return Number.isFinite(created) && nowMs - created >= PENDING_LONG_MS;
}

/** The usual causes of a domain that stays pending for a long time. */
export const PENDING_HINTS = [
  "Confira se o nome e o valor de cada registro foram copiados exatamente, sem espaços e sem repetir o domínio no campo “Nome” (muitos provedores já acrescentam o domínio sozinhos).",
  "Procure registros antigos para o mesmo nome (um CNAME ou A anterior): apague-os, pois o nome só pode apontar para um lugar.",
  "Se o DNS passa por um proxy (como a nuvem laranja do Cloudflare), deixe o registro como “somente DNS”.",
  "Alterações de DNS podem levar de minutos até algumas horas (às vezes 48 h, conforme o TTL antigo). Depois, clique em “Verificar” de novo.",
] as const;

/** Text of the `statusReason` the API sends (English), in pt-BR; null when it is not one we know. */
export function statusReasonText(reason: string | null, hostname = ""): string | null {
  if (!reason) return null;
  if (/does not point to the store yet/i.test(reason)) return `O DNS${hostname ? ` de ${hostname}` : ""} ainda não aponta para a loja: crie o registro abaixo (pode levar um tempo para propagar).`;
  if (/press verify to attach this domain/i.test(reason)) return "A hospedagem dos domínios mudou: clique em “Verificar” para receber os novos registros DNS e atualize o DNS do domínio.";
  if (/Development adapter/i.test(reason)) return "Ambiente de desenvolvimento: clique em “Verificar” para ativar o domínio.";
  if (/TXT record was not found yet/i.test(reason)) return "O registro TXT ainda não foi encontrado: crie-o no seu provedor de DNS e verifique de novo quando ele propagar.";
  if (/TXT record is on the root domain/i.test(reason)) return "O registro TXT foi criado no domínio raiz: ele precisa ficar no nome “_vercel” indicado abaixo.";
  if (/value is wrong/i.test(reason)) return "Existe um registro TXT em “_vercel”, mas o valor está errado: use exatamente o valor indicado abaixo.";
  if (/another Vercel project is still in your DNS/i.test(reason)) return "O registro TXT desta loja está certo, mas um registro TXT antigo (de outro projeto) continua no seu DNS: remova o antigo.";
  if (/verified on another Vercel project|Ownership verification required|Ownership verification did not pass/i.test(reason)) {
    return "Falta confirmar que o domínio é seu: crie o registro TXT indicado abaixo e clique em “Verificar”.";
  }
  if (/already assigned to another Vercel project|already belongs to another project/i.test(reason)) return "Este domínio já está em uso em outro projeto ou não é permitido. Fale com o suporte.";
  if (/not a valid domain name/i.test(reason)) return "Este não é um nome de domínio válido para uma loja. Remova-o e adicione um domínio válido.";
  if (/belongs to another account/i.test(reason)) return "Este domínio pertence a outra conta e não pode ser adicionado sem comprovar a posse. Fale com o suporte.";
  return null;
}

/** Translates the `purpose` text the API attaches to each record (English); unknown texts are shown as they came. */
export function purposeText(purpose: string): string {
  if (/points the subdomain/i.test(purpose)) return "Aponta o subdomínio para a loja.";
  if (/points the root domain/i.test(purpose)) return "Aponta o domínio raiz para a loja.";
  if (/proves you own this domain/i.test(purpose)) return "Prova que o domínio é seu. Pode ser removido depois que o domínio ficar ativo.";
  if (/development adapter/i.test(purpose)) return "Ambiente de desenvolvimento: nenhuma alteração de DNS é necessária.";
  return purpose;
}

/** Toast text after pressing "Verificar". */
export function verifyOutcomeMessage(domain: Pick<StoreDomain, "status" | "hostname" | "statusReason">): string {
  if (domain.status === "active") return "Domínio verificado e ativo.";
  const reason = statusReasonText(domain.statusReason, domain.hostname);
  if (domain.status === "failed") return reason ?? "O domínio foi recusado. Remova-o e adicione outro, ou fale com o suporte.";
  return reason ?? "Ainda pendente: o DNS pode levar um tempo para propagar. Tente de novo em alguns minutos.";
}
