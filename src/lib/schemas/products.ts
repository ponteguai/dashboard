import { z } from "zod";
import { isImageUrl } from "@/lib/domain/urls";
import {
  centsField,
  checkbox,
  clearableText,
  jsonField,
  optionalCentsField,
  optionalText,
  requiredText,
} from "./common";

export const MAX_PRODUCT_IMAGES = 8;

const sku = requiredText("SKU", 64).regex(/^[A-Za-z0-9._-]+$/, "SKU: use apenas letras, números, ponto, hífen e sublinhado.");

const imageUrls = jsonField(
  z
    .array(
      z
        .string()
        .trim()
        .min(10, "Imagem: informe uma URL https válida.")
        .max(500, "Imagem: a URL pode ter no máximo 500 caracteres.")
        .refine(isImageUrl, "Imagem: a URL deve começar com https://"),
    )
    .max(MAX_PRODUCT_IMAGES, `Imagens: no máximo ${MAX_PRODUCT_IMAGES}.`),
  "Imagens",
);

const wholesaleBelowRetail = (value: { retailPriceCents: number; wholesalePriceCents: number | null }) =>
  value.wholesalePriceCents === null || value.wholesalePriceCents <= value.retailPriceCents;

export const createProductSchema = z
  .object({
    sku,
    name: requiredText("Nome", 200),
    description: optionalText("Descrição", 5000),
    retailPriceCents: centsField("Preço de varejo"),
    wholesalePriceCents: optionalCentsField("Preço de atacado"),
    imageUrls,
  })
  .refine(wholesaleBelowRetail, { path: ["wholesalePriceCents"], error: "O preço de atacado não pode ser maior que o de varejo." });

export const updateProductSchema = z
  .object({
    sku,
    name: requiredText("Nome", 200),
    description: clearableText("Descrição", 5000),
    retailPriceCents: centsField("Preço de varejo"),
    wholesalePriceCents: optionalCentsField("Preço de atacado"),
    imageUrls,
    active: checkbox,
  })
  .refine(wholesaleBelowRetail, { path: ["wholesalePriceCents"], error: "O preço de atacado não pode ser maior que o de varejo." });

export const publishProductSchema = z.object({
  storeId: z.guid(),
  productId: z.guid(),
  visible: checkbox,
  priceCents: optionalCentsField("Preço na loja"),
  position: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? Number(value) : 0))
    .refine((value) => Number.isInteger(value) && value >= 0 && value <= 100_000, "Posição: informe um inteiro entre 0 e 100000."),
});
