/** Pure parts of the client-side image preparation for the AI studio (the canvas work lives behind `ImageCodec`, see `image-prepare.ts`). */

export const MAX_IMAGES = 3;
/** Longest side after downscaling. */
export const MAX_SIDE = 1600;
/**
 * Budget for the whole Server Action request that carries the images (base64 data URLs inflate the bytes by ~33%).
 * Vercel rejects request bodies above 4.5 MB with a 413, and `serverActions.bodySizeLimit` is 4 MB: stay well under both,
 * leaving room for the prompt, the URL and the multipart framing.
 */
export const REQUEST_BUDGET_BYTES = 3_500_000;
/** Hard limit of the API per image (decoded bytes). */
export const MAX_IMAGE_BYTES = 1_500_000;
/** Raw files above this are not even decoded (protects the browser from huge uploads). */
export const MAX_SOURCE_BYTES = 20_000_000;
/** Decoded pixels above this are refused (a small file can still hold a huge picture). */
export const MAX_SOURCE_PIXELS = 100_000_000;

export const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

const EXTENSION_TYPES: Record<string, (typeof ACCEPTED_TYPES)[number]> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

export function isAcceptedImageType(type: string): boolean {
  return (ACCEPTED_TYPES as readonly string[]).includes(type);
}

function extensionOf(name: string | undefined): string {
  const match = /\.([a-z0-9]+)$/i.exec(name ?? "");
  return match ? match[1]!.toLowerCase() : "";
}

/** HEIC/HEIF (iPhone photos): browsers cannot decode them, so they need their own message. Some systems send no MIME type, hence the extension. */
export function isHeicFile(file: { type: string; name?: string }): boolean {
  return /^image\/hei[cf]/i.test(file.type) || ["heic", "heif"].includes(extensionOf(file.name));
}

/** The MIME type of a picked file; falls back to the extension when the system did not report one (common for pasted/dragged files). */
export function effectiveImageType(file: { type: string; name?: string }): string {
  return file.type || EXTENSION_TYPES[extensionOf(file.name)] || "";
}

/** Size after scaling to fit `maxSide` on the longest side (never upscales), at least 1px. */
export function scaledSize(width: number, height: number, maxSide: number = MAX_SIDE): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 1, height: 1 };
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Decoded size of the base64 payload of a data URL (or of a bare base64 string). */
export function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.includes(",") ? dataUrl.slice(dataUrl.indexOf(",") + 1) : dataUrl;
  const clean = base64.replace(/\s+/g, "");
  if (clean.length === 0) return 0;
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.floor((clean.length * 3) / 4) - padding;
}

/** Bytes a data URL adds to the request body (it travels as text, so its length). */
export function payloadBytes(dataUrl: string): number {
  return dataUrl.length;
}

/** Estimated length of the base64 text for `decodedBytes` of binary data. */
export function base64Length(decodedBytes: number): number {
  return Math.ceil(Math.max(0, decodedBytes) / 3) * 4;
}

const DATA_URL_PREFIX_LENGTH = "data:image/jpeg;base64,".length;

/**
 * Payload budget for the next image: the room left in the request divided by the free slots, so images added one at a
 * time can never exceed the total, and never more than the API accepts for one image.
 */
export function imageBudget(keptPayloadBytes: number, keptCount: number, total: number = REQUEST_BUDGET_BYTES): number {
  const slots = Math.max(1, MAX_IMAGES - keptCount);
  const share = Math.floor(Math.max(0, total - keptPayloadBytes) / slots);
  return Math.min(share, base64Length(MAX_IMAGE_BYTES) + DATA_URL_PREFIX_LENGTH);
}

export interface CompressionAttempt {
  maxSide: number;
  quality: number;
}

/**
 * Tried in order until the result fits the budget: the nominal 1600 px / q0.85 first, then lighter and smaller. Finite on
 * purpose: when the last one still does not fit, the image is refused (never an endless loop).
 */
export const COMPRESSION_ATTEMPTS: readonly CompressionAttempt[] = [
  { maxSide: 1600, quality: 0.85 },
  { maxSide: 1600, quality: 0.75 },
  { maxSide: 1600, quality: 0.65 },
  { maxSide: 1280, quality: 0.7 },
  { maxSide: 1280, quality: 0.55 },
  { maxSide: 1024, quality: 0.6 },
  { maxSide: 1024, quality: 0.45 },
  { maxSide: 800, quality: 0.5 },
  { maxSide: 640, quality: 0.4 },
];

export type AttemptVerdict = "accept" | "retry";

/** Stop as soon as an attempt fits the budget (its data URL length, see `payloadBytes`). */
export function judgeAttempt(payload: number, budget: number): AttemptVerdict {
  return payload <= budget ? "accept" : "retry";
}

export type FileCheck = { ok: true } | { ok: false; message: string };

/** First checks on a picked file (before decoding it). */
export function checkImageFile(file: { type: string; size: number; name?: string }, currentCount: number): FileCheck {
  const label = file.name ?? "Arquivo";
  if (currentCount >= MAX_IMAGES) return { ok: false, message: `Envie no máximo ${MAX_IMAGES} imagens.` };
  if (isHeicFile(file)) {
    return { ok: false, message: `${label}: o formato HEIC/HEIF (fotos do iPhone) não é suportado pelo navegador. Converta para JPEG ou PNG (no iPhone: Ajustes > Câmera > Formatos > Mais Compatível) e envie de novo.` };
  }
  if (!isAcceptedImageType(effectiveImageType(file))) return { ok: false, message: `${label}: envie imagens PNG, JPEG ou WebP.` };
  if (file.size === 0) return { ok: false, message: `${label}: o arquivo está vazio.` };
  if (file.size > MAX_SOURCE_BYTES) return { ok: false, message: `${label}: a imagem tem ${formatKb(file.size)} e o limite é ${Math.round(MAX_SOURCE_BYTES / 1_000_000)} MB. Use uma imagem menor.` };
  return { ok: true };
}

export function formatKb(bytes: number): string {
  return bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1).replace(".", ",")} MB`;
}

