import { z } from "zod";
import { SHIPMENT_STATUSES } from "@/lib/domain/status";
import { checkbox, clearablePattern, clearableText, dateField, jsonField, optionalText, PHONE_RE, requiredText, uuidField } from "./common";
import { localDateTimeToIso } from "@/lib/domain/carriers";

const quantity = z
  .number({ error: "Quantidade inválida." })
  .int("Quantidade: use um número inteiro.")
  .min(1, "Quantidade: mínimo 1.")
  .max(1_000_000, "Quantidade muito alta.");

const catalogLine = z.object({ productId: uuidField("Produto"), quantity }).strict();
const customLine = z
  .object({
    description: z.string().trim().min(1, "Descrição do item: campo obrigatório.").max(300, "Descrição do item: no máximo 300 caracteres."),
    unitPriceCents: z.number({ error: "Preço do item inválido." }).int("Preço do item inválido.").min(0, "Preço do item inválido.").max(Number.MAX_SAFE_INTEGER),
    quantity,
  })
  .strict();

export const createOrderSchema = z.object({
  storeId: uuidField("Loja"),
  customerId: uuidField("Cliente"),
  items: jsonField(
    z.array(z.union([catalogLine, customLine])).min(1, "Adicione pelo menos um item.").max(500, "No máximo 500 itens."),
    "Itens",
  ),
  notes: optionalText("Observações", 2000),
});

/** Notes of an existing order (the delivery address is parsed by `addressFormSchema`). Blank clears the notes. */
export const updateOrderSchema = z.object({
  orderId: uuidField("Pedido"),
  notes: clearableText("Observações", 2000),
});

/** Blank text fields become `null`: a new shipment simply has no value, an update clears it. */
const shipmentDetails = {
  carrier: clearableText("Transportadora", 100),
  // A code from GET /carriers; blank = free-text carrier ("Outra")
  carrierCode: clearablePattern("Transportadora", /^[a-z0-9_]{2,30}$/, "Transportadora: escolha uma da lista.", 30),
  // Spaces are dropped here like the API does ("ab 123 456 789 br"); the API then upper-cases and checks the carrier's format
  trackingCode: z
    .string()
    .trim()
    .max(80, "Código de rastreio: use no máximo 64 caracteres.")
    .transform((value) => value.replace(/\s+/g, ""))
    .refine((value) => value === "" || /^[A-Za-z0-9._-]{3,64}$/.test(value), "Código de rastreio: de 3 a 64 caracteres (letras, números, ponto, hífen e sublinhado).")
    .optional()
    .transform((value) => (value ? value : null)),
  estimatedDeliveryDate: dateField("Previsão de entrega"),
  contactName: clearableText("Nome do contato", 200),
  contactPhone: clearablePattern("Telefone de contato", PHONE_RE, "Telefone de contato: use de 8 a 20 dígitos, com + e separadores opcionais.", 20),
  notes: clearableText("Observações", 2000),
  // "Usar mesmo assim": save a tracking code that does not match the carrier's usual format
  force: checkbox,
};

const allocation = z
  .object({ orderItemId: uuidField("Item"), quantity: z.number({ error: "Quantidade inválida." }).int("Quantidade: use um número inteiro.").min(0).max(1_000_000) })
  .strict();

export const addShipmentSchema = z.object({
  items: jsonField(
    z
      .array(allocation)
      .transform((lines) => lines.filter((line) => line.quantity > 0))
      .refine((lines) => lines.length > 0, "Selecione pelo menos um item para este envio."),
    "Itens do envio",
  ),
  ...shipmentDetails,
});

export const updateShipmentSchema = z.object({
  shipmentId: uuidField("Envio"),
  status: z.enum(SHIPMENT_STATUSES, { error: "Status do envio inválido." }),
  ...shipmentDetails,
});

/** A manual timeline entry (it does not change the shipment status). `occurredAt` is Brasília time, blank = now. */
export const addShipmentEventSchema = z.object({
  shipmentId: uuidField("Envio"),
  description: requiredText("Descrição", 500),
  location: optionalText("Local", 200),
  occurredAt: z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (!value) return undefined;
      const iso = localDateTimeToIso(value);
      if (!iso) {
        ctx.addIssue({ code: "custom", message: "Data e hora: formato inválido." });
        return z.NEVER;
      }
      if (Date.parse(iso) > Date.now() + 5 * 60_000) {
        ctx.addIssue({ code: "custom", message: "Data e hora: o evento não pode estar no futuro." });
        return z.NEVER;
      }
      return iso;
    }),
  visibleToBuyer: checkbox,
});

export const paymentLinkSchema = z.object({
  acceptedMethods: jsonField(
    z.array(z.enum(["pix", "credit_card", "boleto"])).min(1, "Escolha pelo menos uma forma de pagamento."),
    "Formas de pagamento",
  ),
  maxInstallments: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? Number(value) : 1))
    .refine((value) => Number.isInteger(value) && value >= 1 && value <= 12, "Parcelas: escolha de 1 a 12."),
});
