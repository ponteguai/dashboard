import type { AiAccess } from "@/lib/api/types";

/** What the AI-access screen shows: the platform switch (`mcp.available`) decides first, then the company's own switch. */
export type AiAccessState = "unavailable" | "on" | "off";

export function aiAccessState(access: Pick<AiAccess, "enabled" | "mcp">): AiAccessState {
  if (!access.mcp.available) return "unavailable";
  return access.enabled ? "on" : "off";
}

/** The "Conectar IA" menu entry only appears while the connection can actually work (platform and company both on). */
export const showsConnectEntry = (access: AiAccess | null | undefined): boolean => aiAccessState(access ?? { enabled: false, mcp: { available: false, url: null } }) === "on";

/** What an AI client can do once the owner turns the switch on (mirrors the API's tool catalogue). */
export const AI_CAN_DO: readonly string[] = [
  "Produtos: consultar, cadastrar, alterar e ativar ou desativar (nada é apagado de vez).",
  "Pedidos e envios: consultar, marcar como pago, cancelar, criar e atualizar envios (inclui o código de rastreio) e registrar eventos na linha do tempo.",
  "Clientes: consultar e atualizar dados de cadastro.",
  "Configurações da loja e design (tema): consultar, alterar e gerar uma prévia.",
  "Pedidos sob consulta (rascunhos de pedido vindos do WhatsApp): consultar, aprovar com preços ou recusar.",
];

/** What it can never do, whatever the person's role. */
export const AI_CANNOT_DO: readonly string[] = [
  "Reembolsos (só consulta o status que aparece no pedido).",
  "Assinatura e cobrança.",
  "Equipe e convites.",
  "Domínios.",
  "Credenciais (chaves de pagamento e de transportadoras), envio de imagens, exportação da atividade e o próprio interruptor de acesso por IA.",
];

/** The points the owner must understand before turning it on (shown on the screen and again in the confirmation). */
export const AI_ACCESS_NOTES: readonly string[] = [
  "A IA age com as permissões de quem entra: cada pessoa faz login com a própria conta e só pode o que a função dela na empresa permite (por exemplo, um operador não altera configurações da loja).",
  "Toda alteração feita por IA aparece em “Atividade” marcada como feita por um cliente de IA, com o e-mail mascarado da pessoa e o nome do cliente.",
  "Dados pessoais de compradores (nome, telefone, e-mail e endereço) que a função da pessoa já pode ver passam a poder ser lidos pelo cliente de IA, que os processa fora do Ponteguai.",
  "Somente o proprietário pode ligar ou desligar este acesso.",
];

export const ENABLE_CONFIRM = {
  title: "Permitir que assistentes de IA acessem esta empresa?",
  description:
    "Quem tiver uma função na empresa poderá conectar um assistente de IA (Claude, Cursor, VS Code...) com a própria conta e usá-lo para consultar e alterar produtos, pedidos, envios, clientes e configurações da loja. A IA lê os dados pessoais de compradores que a função da pessoa pode ver, e tudo o que ela alterar fica registrado em “Atividade”. Reembolsos, cobrança, equipe e credenciais ficam fora do alcance da IA.",
  confirmLabel: "Permitir acesso por IA",
} as const;

export const DISABLE_CONFIRM = {
  title: "Desligar o acesso por IA?",
  description: "As conexões existentes deixam de funcionar imediatamente: na próxima chamada, os assistentes de IA recebem a resposta de que o acesso está desligado. Nada que já foi alterado é desfeito. Você pode ligar de novo quando quiser.",
  confirmLabel: "Desligar acesso por IA",
} as const;

export const aiAccessSuccessMessage = (enabled: boolean): string => (enabled ? "Acesso por IA ligado." : "Acesso por IA desligado. As conexões existentes pararam de funcionar.");

/** A message specific to this action for the errors people can actually hit; `null` falls back to the generic text of the code. */
export function aiAccessErrorMessage(code: string | undefined, enabling: boolean): string | null {
  const verb = enabling ? "ligar" : "desligar";
  switch (code) {
    case "forbidden":
      return `Somente o proprietário da empresa pode ${verb} o acesso por IA.`;
    case "tenant_suspended":
      return `Esta empresa está suspensa pela plataforma, então não é possível ${verb} o acesso por IA agora. Fale com o suporte para reativá-la.`;
    case "conflict":
      return "O acesso por IA foi alterado ao mesmo tempo por outra pessoa. Atualize a página e confira o estado atual.";
    case "not_found":
      return "Empresa não encontrada. Atualize a página ou escolha a empresa de novo.";
    default:
      return null;
  }
}

export const MCP_UNAVAILABLE_NOTE = "O acesso por IA não está disponível neste ambiente: a plataforma não ativou o servidor de IA. Quando for ativado, o interruptor aparece aqui.";
