import { z } from "zod";
import type { ShippingAddress } from "@/lib/api/types";
import { cepDigits, isValidUf } from "@/lib/domain/address";
import { optionalText, requiredText } from "./common";

/** Same rules as the API's `parseShippingAddress`, with pt-BR messages keyed by field. */
export const addressSchema = z.object({
  recipientName: requiredText("Nome do destinatário", 120, 2),
  postalCode: z
    .string({ error: "CEP: campo obrigatório." })
    .transform(cepDigits)
    .refine((value) => value.length === 8, "CEP: informe os 8 dígitos."),
  street: requiredText("Rua", 160),
  number: requiredText("Número", 20),
  complement: optionalText("Complemento", 80).transform((value) => value ?? null),
  neighborhood: requiredText("Bairro", 80),
  city: requiredText("Cidade", 80),
  state: z
    .string({ error: "UF: campo obrigatório." })
    .trim()
    .toUpperCase()
    .refine(isValidUf, "UF: escolha um estado brasileiro."),
});

const text = z.string().optional();

export type AddressFormValue = { delivery: boolean; shippingAddress: ShippingAddress | null };

/**
 * The delivery section of a form: `delivery=delivery` + the address fields, or `delivery=pickup` (no address).
 * Field errors come keyed by the field name (`postalCode`, `state`...).
 */
export const addressFormSchema = z
  .object({
    delivery: z.enum(["pickup", "delivery"]).optional(),
    recipientName: text,
    postalCode: text,
    street: text,
    number: text,
    complement: text,
    neighborhood: text,
    city: text,
    state: text,
  })
  .transform((value, ctx): AddressFormValue => {
    if (value.delivery !== "delivery") return { delivery: false, shippingAddress: null };
    const parsed = addressSchema.safeParse(value);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
      return z.NEVER;
    }
    return { delivery: true, shippingAddress: parsed.data };
  });
