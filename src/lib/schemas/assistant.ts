import { z } from "zod";
import { AGENT_MODEL_RE, AGENT_NAME_MAX, AGENT_PROMPT_MAX, STAFF_MESSAGE_MAX } from "@/lib/domain/assistant";
import { AGENT_TOOLS } from "@/lib/api/types";
import { parseReaisToCents } from "@/lib/format/money";
import { checkbox, jsonField, optionalText, requiredText, uuidField } from "./common";

const temperature = z
  .string({ error: "Temperatura: campo obrigatório." })
  .trim()
  .transform((value) => Number(value.replace(",", ".")))
  .refine((value) => Number.isFinite(value) && value >= 0 && value <= 1, "Temperatura: informe um valor entre 0 e 1.")
  .transform((value) => Math.round(value * 100) / 100);

const tools = jsonField(
  z.array(z.enum(AGENT_TOOLS, { error: "Ferramenta desconhecida." })).transform((list) => [...new Set(list)]),
  "Ferramentas",
);

const model = z
  .string()
  .trim()
  .max(100, "Modelo: use no máximo 100 caracteres.")
  .refine((value) => value === "" || AGENT_MODEL_RE.test(value), "Modelo: use apenas letras, números, ponto, hífen, dois-pontos e barra.")
  .optional();

const agentFields = {
  name: requiredText("Nome", AGENT_NAME_MAX),
  systemPrompt: z.string().max(AGENT_PROMPT_MAX, `Instruções: use no máximo ${AGENT_PROMPT_MAX} caracteres.`).optional().transform((value) => value ?? ""),
  temperature,
  enabledTools: tools,
  active: checkbox,
};

export const createAgentSchema = z.object({ ...agentFields, model: model.transform((value) => (value ? value : null)) });
export const updateAgentSchema = z.object({ agentId: uuidField("Agente"), ...agentFields, model: model.transform((value) => (value ? value : null)) });

const channelName = requiredText("Nome do canal", 100);
const optionalAgent = z
  .string()
  .trim()
  .optional()
  .refine((value) => !value || z.guid().safeParse(value).success, "Agente inválido.")
  .transform((value) => (value ? value : null));

export const createChannelSchema = z
  .object({
    storeId: uuidField("Loja"),
    name: channelName,
    integration: z.enum(["baileys", "cloud"], { error: "Tipo de conexão inválido." }),
    agentId: optionalAgent,
    accessToken: z.string().trim().optional(),
    phoneNumberId: z.string().trim().optional(),
    businessId: optionalText("ID da conta business", 60),
  })
  .superRefine((value, ctx) => {
    if (value.integration !== "cloud") return;
    if (!value.accessToken || value.accessToken.length < 10) ctx.addIssue({ code: "custom", path: ["accessToken"], message: "Token de acesso: informe o token (mínimo 10 caracteres)." });
    if (!value.phoneNumberId || value.phoneNumberId.length < 3) ctx.addIssue({ code: "custom", path: ["phoneNumberId"], message: "ID do número: informe o Phone Number ID (mínimo 3 caracteres)." });
  });

export const updateChannelSchema = z.object({
  channelId: uuidField("Canal"),
  name: channelName,
  agentId: optionalAgent,
});

export const staffMessageSchema = z.object({
  conversationId: uuidField("Conversa"),
  text: requiredText("Mensagem", STAFF_MESSAGE_MAX),
});

/** Order request approval: one unit price (centavos) per requested item. */
export const approveOrderRequestSchema = z.object({
  requestId: uuidField("Pedido sob consulta"),
  unitPricesCents: jsonField(
    z
      .array(z.number({ error: "Informe o preço de todos os itens." }).int("Preço inválido.").min(0, "Preço inválido.").max(Number.MAX_SAFE_INTEGER))
      .min(1, "O pedido não tem itens."),
    "Preços",
  ),
});

/**
 * Turns what was typed in the per-line price inputs (reais) into centavos.
 * Returns the index of the first blank or invalid line when something cannot be parsed.
 */
export function parseLinePrices(inputs: readonly string[]): { ok: true; cents: number[] } | { ok: false; index: number } {
  const cents: number[] = [];
  for (const [index, text] of inputs.entries()) {
    const parsed = parseReaisToCents(text);
    if (parsed === null) return { ok: false, index };
    cents.push(parsed);
  }
  return { ok: true, cents };
}
