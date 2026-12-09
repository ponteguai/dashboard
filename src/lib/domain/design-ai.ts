import { MAX_IMAGE_BYTES, MAX_IMAGES, REQUEST_BUDGET_BYTES, dataUrlBytes, formatKb, payloadBytes } from "./image-resize";

export const PROMPT_MAX = 1500;
export const REFERENCE_URL_MAX = 500;

/** Starting points shown as chips under the description field. */
export const EXAMPLE_PROMPTS = [
  "Loja de eletrônicos premium, tons escuros",
  "Moderna e colorida para público jovem",
  "Perfumes importados, visual elegante e minimalista",
  "Moda feminina leve, tons pastel e fontes delicadas",
  "Loja de atacado direta e objetiva, fácil de comprar",
] as const;

const DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/\s]+={0,2}$/;

/** Status text for the long wait (the model takes 20-60 s). */
export function progressMessage(seconds: number): string {
  if (seconds < 5) return "Enviando seu pedido para a IA…";
  if (seconds < 20) return "A IA está analisando a descrição, as imagens e o site de referência…";
  if (seconds < 40) return "Criando as propostas de design…";
  return "Quase lá: validando e montando as prévias (pode levar até 1 minuto)…";
}

export interface SuggestFormInput {
  prompt: string;
  images: string[];
  referenceUrl: string;
  count: number;
}

export type SuggestValidation =
  | { ok: true; input: { prompt?: string; images?: string[]; referenceUrl?: string; count: number } }
  | { ok: false; fieldErrors: Record<string, string> };

function isReferenceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.username || url.password) return false;
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    return url.protocol === "https:" || (local && url.protocol === "http:");
  } catch {
    return false;
  }
}

/** Same checks as the API (before spending a model call): at least one input, limits, formats. Keys: prompt, images, referenceUrl, count, _form. */
export function validateSuggestInput(raw: SuggestFormInput): SuggestValidation {
  const fieldErrors: Record<string, string> = {};
  const prompt = raw.prompt.trim();
  const referenceUrl = raw.referenceUrl.trim();

  if (prompt.length > PROMPT_MAX) fieldErrors.prompt = `A descrição pode ter no máximo ${PROMPT_MAX} caracteres.`;
  if (referenceUrl.length > REFERENCE_URL_MAX) fieldErrors.referenceUrl = `A URL pode ter no máximo ${REFERENCE_URL_MAX} caracteres.`;
  else if (referenceUrl && !isReferenceUrl(referenceUrl)) fieldErrors.referenceUrl = "Informe uma URL válida que comece com https://.";

  if (raw.images.length > MAX_IMAGES) fieldErrors.images = `Envie no máximo ${MAX_IMAGES} imagens.`;
  else {
    const bad = raw.images.findIndex((image) => !DATA_URL.test(image) || dataUrlBytes(image) === 0 || dataUrlBytes(image) > MAX_IMAGE_BYTES);
    if (bad >= 0) fieldErrors.images = `Imagem ${bad + 1}: use PNG, JPEG ou WebP de até ${String(MAX_IMAGE_BYTES / 1_000_000).replace(".", ",")} MB.`;
    else {
      const total = raw.images.reduce((sum, image) => sum + payloadBytes(image), 0);
      if (total > REQUEST_BUDGET_BYTES) fieldErrors.images = `As imagens somam ${formatKb(total)} e o limite do envio é ${formatKb(REQUEST_BUDGET_BYTES)}. Remova uma imagem ou use imagens menores.`;
    }
  }

  if (!Number.isInteger(raw.count) || raw.count < 1 || raw.count > 3) fieldErrors.count = "Escolha de 1 a 3 sugestões.";
  if (!prompt && raw.images.length === 0 && !referenceUrl) fieldErrors._form = "Descreva a loja, envie uma imagem ou informe uma URL de referência.";

  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };
  return {
    ok: true,
    input: {
      ...(prompt ? { prompt } : {}),
      ...(raw.images.length > 0 ? { images: raw.images } : {}),
      ...(referenceUrl ? { referenceUrl } : {}),
      count: raw.count,
    },
  };
}

// ---------------------------------------------------------------- API error text -> form fields

function themeDetail(detail: string): string {
  const max = /at most (\d+) characters/.exec(detail);
  if (max) return `use no máximo ${max[1]} caracteres.`;
  if (/^required$|Required|expected string, received undefined/i.test(detail)) return "campo obrigatório.";
  if (/must look like/i.test(detail)) return "use o formato #rrggbb (ex.: #1a2b3c).";
  if (/no markup or control/i.test(detail)) return "não use < > nem caracteres de controle.";
  if (/Invalid option|expected one of|Invalid enum|Invalid input/i.test(detail)) return "valor não permitido.";
  if (/Unrecognized key/i.test(detail)) return "campo não reconhecido.";
  return "valor inválido.";
}

const REFERENCE_MESSAGES: Array<[RegExp, string]> = [
  [/valid URL/i, "Informe uma URL válida."],
  [/use https/i, "A URL precisa começar com https://."],
  [/credentials/i, "A URL não pode ter usuário e senha."],
  [/default https port/i, "Use a porta padrão (https) do site."],
  [/public website/i, "Use o endereço de um site público."],
  [/at most 500/i, `A URL pode ter no máximo ${REFERENCE_URL_MAX} caracteres.`],
];

/**
 * Field errors the design endpoints report in their messages, keyed like the forms:
 * `theme.hero.headline: at most 80 characters` -> `{ "hero.headline": "use no máximo 80 caracteres." }`;
 * `images[1] ...` -> `images`; also `prompt`, `referenceUrl`, `count` and `_form` (nothing to generate from).
 */
export function designFieldErrors(message: string): Record<string, string> | undefined {
  const errors: Record<string, string> = {};
  const put = (key: string, text: string) => {
    if (!(key in errors)) errors[key] = text;
  };

  for (const part of message.split(/;\s*/)) {
    const theme = /^theme\.([\w.]+?)(?::|\s)\s*(.*)$/.exec(part.trim());
    if (theme) {
      put(theme[1]!, themeDetail(theme[2] ?? ""));
      continue;
    }
    const image = /^images\[(\d+)\]\s*(.*)$/.exec(part);
    if (image) {
      const n = Number(image[1]) + 1;
      const detail = image[2] ?? "";
      if (/base64 data URL/i.test(detail)) put("images", `Imagem ${n}: use PNG, JPEG ou WebP.`);
      else if (/MB/i.test(detail)) put("images", `Imagem ${n}: no máximo ${String(MAX_IMAGE_BYTES / 1_000_000).replace(".", ",")} MB.`);
      else if (/not a valid/i.test(detail)) put("images", `Imagem ${n}: o arquivo não é uma imagem válida.`);
      else put("images", `Imagem ${n}: imagem inválida.`);
      continue;
    }
    if (/^images must/i.test(part)) put("images", `Envie no máximo ${MAX_IMAGES} imagens.`);
    else if (/^prompt must/i.test(part)) put("prompt", `A descrição pode ter no máximo ${PROMPT_MAX} caracteres.`);
    else if (/^count must/i.test(part)) put("count", "Escolha de 1 a 3 sugestões.");
    else if (/^describe the store/i.test(part)) put("_form", "Descreva a loja, envie uma imagem ou informe uma URL de referência.");
    else if (/^referenceUrl/i.test(part)) put("referenceUrl", REFERENCE_MESSAGES.find(([pattern]) => pattern.test(part))?.[1] ?? "URL de referência inválida.");
  }
  return Object.keys(errors).length > 0 ? errors : undefined;
}
