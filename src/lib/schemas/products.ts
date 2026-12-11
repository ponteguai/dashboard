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

const SKU_CHARACTERS = "SKU: use apenas letras, números, ponto, hífen e sublinhado.";
const sku = requiredText("SKU", 64).regex(/^[A-Za-z0-9._-]+$/, SKU_CHARACTERS);
/** On creation a blank SKU is left out: the API generates one from the name. */
const optionalSku = z
  .string()
  .optional()
  .transform((value) => (value ?? "").trim())
  .pipe(z.string().max(64, "SKU: use no máximo 64 caracteres.").regex(/^[A-Za-z0-9._-]*$/, SKU_CHARACTERS))
  .transform((value) => value || undefined);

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

export const MAX_BRAND_LENGTH = 80;
export const MAX_PRODUCT_TAGS = 20;
export const MAX_TAG_LENGTH = 40;
/** Tags the product list can require at once (API limit). */
export const MAX_FILTER_TAGS = 5;

const collapseSpaces = (text: string) => text.trim().replace(/\s+/g, " ");

/** "Masculino, amadeirado ,masculino" -> ["masculino", "amadeirado"]: trimmed, lowercase and unique, as the API stores them. */
export function parseTagList(text: string): string[] {
  return [...new Set(text.split(",").map((tag) => collapseSpaces(tag).toLocaleLowerCase("pt-BR")).filter(Boolean))];
}

const brandText = z
  .string()
  .optional()
  .transform((value) => collapseSpaces(value ?? ""))
  .pipe(z.string().max(MAX_BRAND_LENGTH, `Marca: use no máximo ${MAX_BRAND_LENGTH} caracteres.`));

/** Comma-separated input -> tag list. */
const tagsText = z
  .string()
  .optional()
  .transform((value, ctx) => {
    const tags = parseTagList(value ?? "");
    if (tags.some((tag) => tag.length > MAX_TAG_LENGTH)) {
      ctx.addIssue({ code: "custom", message: `Tags: cada tag pode ter no máximo ${MAX_TAG_LENGTH} caracteres.` });
      return z.NEVER;
    }
    if (tags.length > MAX_PRODUCT_TAGS) {
      ctx.addIssue({ code: "custom", message: `Tags: no máximo ${MAX_PRODUCT_TAGS} por produto.` });
      return z.NEVER;
    }
    return tags;
  });

export const createProductSchema = z
  .object({
    sku: optionalSku,
    name: requiredText("Nome", 200),
    description: optionalText("Descrição", 5000),
    brand: brandText.transform((value) => value || undefined),
    tags: tagsText.transform((tags) => (tags.length > 0 ? tags : undefined)),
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
    brand: brandText.transform((value) => value || null),
    tags: tagsText.transform((tags) => (tags.length > 0 ? tags : null)),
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
