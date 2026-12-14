import { z } from "zod";
import { isValidSlug, slugHints } from "@/lib/domain/slug";
import { isImageUrl, normalizeHostnameInput, parseHttpsOrigin } from "@/lib/domain/urls";
import { checkbox, clearablePattern, clearableText, EMAIL_RE, jsonField, requiredText } from "./common";

export const MAX_ALLOWED_ORIGINS = 3;

const slug = z
  .string({ error: "Endereço (slug): campo obrigatório." })
  .trim()
  .toLowerCase()
  .superRefine((value, ctx) => {
    if (isValidSlug(value)) return;
    const hints = slugHints(value);
    ctx.addIssue({ code: "custom", message: `Endereço (slug): ${hints[0] ?? "valor inválido."}` });
  });

export const createStoreSchema = z.object({
  name: requiredText("Nome", 120, 2),
  slug,
});

const logoUrl = z
  .string()
  .trim()
  .max(500, "Logo: use no máximo 500 caracteres.")
  .refine((value) => value === "" || isImageUrl(value), "Logo: a URL deve começar com https://")
  .optional()
  .transform((value) => (value ? value : null));

const primaryColor = z
  .string()
  .trim()
  .refine((value) => value === "" || /^#[0-9a-fA-F]{6}$/.test(value), "Cor: use o formato #rrggbb.")
  .optional()
  .transform((value) => (value ? value.toLowerCase() : null));

const LOCALHOST_RE = /^https:\/\/(localhost|127\.0\.0\.1)(:|$)/;

/** The store's own frontend (main address): blank -> `null`. */
const externalFrontendUrl = z
  .string()
  .trim()
  .optional()
  .transform((value, ctx) => {
    if (!value) return null;
    const origin = parseHttpsOrigin(value);
    if (!origin) {
      ctx.addIssue({ code: "custom", message: `Endereço principal "${value}" inválido: use https://dominio.com, sem caminho.` });
      return z.NEVER;
    }
    if (LOCALHOST_RE.test(origin)) {
      ctx.addIssue({ code: "custom", message: "localhost já é sempre permitido: não use como endereço da loja." });
      return z.NEVER;
    }
    return origin;
  });

const allowedOrigins = jsonField(
  z
    .array(z.string().trim())
    .transform((origins, ctx) => {
      const normalized: string[] = [];
      for (const raw of origins) {
        if (raw === "") continue;
        const origin = parseHttpsOrigin(raw);
        if (!origin) {
          ctx.addIssue({ code: "custom", message: `Origem "${raw}" inválida: use https://dominio.com, sem caminho.` });
          return z.NEVER;
        }
        if (LOCALHOST_RE.test(origin)) {
          ctx.addIssue({ code: "custom", message: "localhost já é sempre permitido: não precisa listar." });
          return z.NEVER;
        }
        if (!normalized.includes(origin)) normalized.push(origin);
      }
      return normalized;
    }),
  "Origens permitidas",
);

export const updateStoreSchema = z.object({
  name: requiredText("Nome", 120, 2),
  slug,
  status: z.enum(["active", "suspended"], { error: "Status inválido." }),
  description: clearableText("Descrição", 500),
  logoUrl,
  primaryColor,
  contactEmail: clearablePattern("E-mail de contato", EMAIL_RE, "E-mail de contato: informe um endereço válido.", 200),
  contactPhone: clearablePattern("Telefone de contato", /^\+?[0-9 ()-]{8,30}$/, "Telefone de contato: use de 8 a 30 dígitos, com + e separadores opcionais.", 30),
  // Absent means unchecked: the settings form always carries the switch
  notifyBuyersOnShipment: checkbox,
  notifyBuyersOnRefund: checkbox,
  notifyBuyersWhatsappOnOrder: checkbox,
  notifyBuyersWhatsappOnShipment: checkbox,
  notifyBuyersWhatsappOnRefund: checkbox,
  notifyBuyersWhatsappOnUnpaid: checkbox,
  // Blank clears it: the staff number is optional and private
  handoffAlertPhone: clearablePattern("Número para avisos da equipe", /^\+?[0-9 ()-]{8,30}$/, "Número para avisos da equipe: use de 8 a 30 dígitos, com + e separadores opcionais.", 30),
});

/** The store's own frontend (Aparência tab): its main address and the origins that are also allowed to call the API. */
export const externalFrontendSchema = z
  .object({ externalFrontendUrl, allowedOrigins })
  .transform((value, ctx) => {
    // The main address is not repeated among the "also allowed" ones, which need it and are limited
    const extras = value.allowedOrigins.filter((origin) => origin !== value.externalFrontendUrl);
    if (extras.length > 0 && value.externalFrontendUrl === null) {
      ctx.addIssue({ code: "custom", path: ["allowedOrigins"], message: "Origens também permitidas: informe primeiro o endereço da loja." });
      return z.NEVER;
    }
    if (extras.length > MAX_ALLOWED_ORIGINS) {
      ctx.addIssue({ code: "custom", path: ["allowedOrigins"], message: `Origens também permitidas: no máximo ${MAX_ALLOWED_ORIGINS}.` });
      return z.NEVER;
    }
    return { ...value, allowedOrigins: extras };
  });

export const addDomainSchema = z.object({
  hostname: z
    .string({ error: "Domínio: campo obrigatório." })
    .transform(normalizeHostnameInput)
    .refine((value) => /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value), "Domínio: informe um domínio válido, como loja.exemplo.com.br."),
});

export const paymentCredentialsSchema = z.object({
  secretKey: z
    .string({ error: "Chave secreta: campo obrigatório." })
    .trim()
    .regex(/^\S{16,200}$/, "Chave secreta: de 16 a 200 caracteres, sem espaços."),
  publicKey: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || /^\S{16,200}$/.test(value), "Chave pública: de 16 a 200 caracteres, sem espaços.")
    .transform((value) => (value ? value : undefined)),
});
