import { z } from "zod";
import { originOf } from "@/lib/security/csp";

export const UPLOAD_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export type UploadContentType = (typeof UPLOAD_CONTENT_TYPES)[number];
export const UPLOAD_PURPOSES = ["product", "logo", "banner"] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

const TYPE_BY_EXTENSION: Record<string, UploadContentType> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };

/** For `<input accept>`: the extensions too, because some browsers report no MIME type for AVIF. */
export const UPLOAD_ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/avif", ".jpg", ".jpeg", ".png", ".webp", ".avif"].join(",");

/** The API's own ceiling for `UPLOAD_MAX_BYTES`. The real limit (per server) arrives with each ticket. */
export const API_MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
/** What the API uses unless configured otherwise: shown in hints before any ticket was issued. */
export const DEFAULT_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

/** `5242880` -> `5 MB`, `1572864` -> `1,5 MB` (binary megabytes, as the API counts). */
export function formatMegabytes(bytes: number): string {
  const megabytes = bytes / (1024 * 1024);
  const text = megabytes >= 10 || Number.isInteger(megabytes) ? String(Math.round(megabytes)) : megabytes.toFixed(1).replace(/\.0$/, "").replace(".", ",");
  return `${text} MB`;
}

export function detectContentType(file: { type: string; name: string }): UploadContentType | null {
  const declared = file.type.trim().toLowerCase();
  if ((UPLOAD_CONTENT_TYPES as readonly string[]).includes(declared)) return declared as UploadContentType;
  if (declared !== "") return null;
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  return extension ? (TYPE_BY_EXTENSION[extension] ?? null) : null;
}

export type FileCheck = { ok: true; contentType: UploadContentType } | { ok: false; message: string };

/** Client-side checks that save a round trip: a supported type, not empty, within `maxBytes`. The API checks again. */
export function validateImageFile(file: { name: string; size: number; type: string }, maxBytes: number = API_MAX_UPLOAD_BYTES): FileCheck {
  const contentType = detectContentType(file);
  if (!contentType) return { ok: false, message: `${file.name}: formato não aceito. Use JPEG, PNG, WebP ou AVIF (SVG e GIF não são aceitos).` };
  if (file.size < 1) return { ok: false, message: `${file.name}: o arquivo está vazio.` };
  if (file.size > maxBytes) return { ok: false, message: `${file.name}: a imagem tem ${formatMegabytes(file.size)}; o máximo é ${formatMegabytes(maxBytes)}.` };
  return { ok: true, contentType };
}

export interface PlannedFiles<F> {
  accepted: Array<{ file: F; contentType: UploadContentType }>;
  rejected: string[];
}

/** Splits a selection/drop into the files that fit (type, size, free slots) and pt-BR reasons for the rest. */
export function planFiles<F extends { name: string; size: number; type: string }>(files: readonly F[], freeSlots: number, maxBytes: number = API_MAX_UPLOAD_BYTES): PlannedFiles<F> {
  const accepted: PlannedFiles<F>["accepted"] = [];
  const rejected: string[] = [];
  for (const file of files) {
    const check = validateImageFile(file, maxBytes);
    if (!check.ok) rejected.push(check.message);
    else if (accepted.length >= freeSlots) rejected.push(`${file.name}: limite de imagens atingido.`);
    else accepted.push({ file, contentType: check.contentType });
  }
  return { accepted, rejected };
}

// ---------------------------------------------------------------- ticket

export interface UploadTicket {
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  publicUrl: string;
  expiresAt: string;
  maxBytes: number;
}

const httpUrl = z
  .string()
  .max(2000)
  .refine((value) => {
    try {
      const url = new URL(value);
      return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "not an http(s) URL");

// Header names the browser would refuse or that make no sense to forward
const FORBIDDEN_HEADERS = /^(host|content-length|connection|cookie|origin|referer|user-agent|transfer-encoding)$/i;

const ticketSchema = z.object({
  uploadUrl: httpUrl,
  method: z.literal("PUT"),
  headers: z.record(z.string().regex(/^[A-Za-z0-9-]{1,64}$/), z.string().max(500)).refine((headers) => !Object.keys(headers).some((name) => FORBIDDEN_HEADERS.test(name)), "forbidden header"),
  publicUrl: httpUrl,
  expiresAt: z.string().refine((value) => !Number.isNaN(Date.parse(value)), "not a date"),
  maxBytes: z.number().int().positive(),
});

/** Validates the API's ticket before it is handed to the browser (never trust a shape we did not check). */
export function parseUploadTicket(value: unknown): { ok: true; ticket: UploadTicket } | { ok: false; message: string } {
  const parsed = ticketSchema.safeParse(value);
  if (!parsed.success) return { ok: false, message: "O servidor devolveu uma autorização de envio inválida. Tente novamente." };
  return { ok: true, ticket: parsed.data };
}

export function isTicketExpired(ticket: Pick<UploadTicket, "expiresAt">, now: number = Date.now(), marginMs = 5_000): boolean {
  return Date.parse(ticket.expiresAt) - marginMs <= now;
}

// ---------------------------------------------------------------- list helpers

/** Moves the item at `index` by `delta` (-1 = earlier), returning a new list; out-of-range moves return the list unchanged. */
export function moveItem<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item as T);
  return next;
}

export function removeAt<T>(list: readonly T[], index: number): T[] {
  return list.filter((_, position) => position !== index);
}

/** Adds an uploaded image: single-image fields (the logo) replace the current one, lists append up to `max`. */
export function addUploadedUrl(current: readonly string[], url: string, max: number): string[] {
  if (max <= 1) return [url];
  if (current.includes(url) || current.length >= max) return [...current];
  return [...current, url];
}

// ---------------------------------------------------------------- availability

/** The store used to request upload tickets for product images: the first active one, else the first, else none. */
export function pickUploadStoreId(stores: ReadonlyArray<{ id: string; status: string }>): string | null {
  return (stores.find((store) => store.status === "active") ?? stores[0])?.id ?? null;
}

export interface UploadsConfig {
  /** Show the uploader at all (the storage origin is allowed by the CSP, or we run in development). */
  enabled: boolean;
  /** `NEXT_PUBLIC_STORAGE_ORIGIN` normalized to an origin, when set. */
  storageOrigin: string | null;
  isDev: boolean;
}

/** Same literal `process.env.NEXT_PUBLIC_*` reads as the rest of the app, so Next inlines them at build time. */
export function uploadsConfigFromEnv(env?: Partial<NodeJS.ProcessEnv>): UploadsConfig {
  const raw = env ? env.NEXT_PUBLIC_STORAGE_ORIGIN : process.env.NEXT_PUBLIC_STORAGE_ORIGIN;
  const isDev = (env ? env.NODE_ENV : process.env.NODE_ENV) !== "production";
  const storageOrigin = originOf(raw);
  return { enabled: storageOrigin !== null || isDev, storageOrigin, isDev };
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The browser may only PUT where the CSP `connect-src` allows: the configured storage origin (or localhost in development). */
export function isUploadOriginAllowed(uploadUrl: string, config: Pick<UploadsConfig, "storageOrigin" | "isDev">): boolean {
  let url: URL;
  try {
    url = new URL(uploadUrl);
  } catch {
    return false;
  }
  if (config.storageOrigin && url.origin === config.storageOrigin) return true;
  return config.isDev && url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname);
}
