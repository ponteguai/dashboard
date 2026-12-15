import { isImageUrl } from "@/lib/domain/urls";
import type { StoreBanner } from "@/lib/api/types";

export const MAX_BANNERS = 6;

export type LinkKind = "none" | "page" | "url";
export type BannerStatus = "visible" | "scheduled" | "ended" | "off";

/** An internal page of the store: one slash, then URL-safe characters (no scheme, no `//`, no backslash). Mirrors the API. */
const INTERNAL_PATH_RE = /^\/(?!\/)[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#[\]]*$/;

export function isInternalPath(value: string): boolean {
  return INTERNAL_PATH_RE.test(value);
}

/** What a saved link is: nothing, a page of the store (`/perfumes`) or an https address. */
export function linkKind(link: string | null): LinkKind {
  if (!link) return "none";
  return link.startsWith("/") ? "page" : "url";
}

function isHttpsAddress(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** The fields of a banner as the owner edits them (empty strings for what is blank). */
export interface BannerDraft {
  imageUrl: string;
  mobileImageUrl: string;
  alt: string;
  title: string;
  text: string;
  ctaLabel: string;
  link: string;
  startsAt: string | null;
  endsAt: string | null;
}

/** The first thing wrong with a banner, in pt-BR, or null. */
export function bannerProblem(banner: BannerDraft): string | null {
  if (banner.imageUrl.trim() === "") return "envie a imagem para telas grandes.";
  if (!isImageUrl(banner.imageUrl.trim())) return "a imagem deve ter uma URL que comece com https://.";
  if (banner.mobileImageUrl.trim() !== "" && !isImageUrl(banner.mobileImageUrl.trim())) return "a imagem para celular deve ter uma URL que comece com https://.";
  if (banner.alt.trim() === "") return "descreva a imagem (texto alternativo).";
  const link = banner.link.trim();
  if (link !== "") {
    if (link.startsWith("/") ? !isInternalPath(link) : !isHttpsAddress(link)) return "o link deve ser uma página da loja (como /perfumes) ou um endereço https://.";
  }
  if (banner.ctaLabel.trim() !== "" && link === "") return "o botão precisa de um link.";
  if (banner.startsAt && banner.endsAt && Date.parse(banner.endsAt) <= Date.parse(banner.startsAt)) return "o fim deve ser depois do início.";
  return null;
}

/** Where a banner is in its life: shown now, waiting for its start, past its end, or switched off by the owner. */
export function bannerStatus(banner: Pick<StoreBanner, "active" | "startsAt" | "endsAt">, now: Date): BannerStatus {
  if (!banner.active) return "off";
  const time = now.getTime();
  if (banner.startsAt && Date.parse(banner.startsAt) > time) return "scheduled";
  if (banner.endsAt && Date.parse(banner.endsAt) <= time) return "ended";
  return "visible";
}

const pad = (value: number) => String(value).padStart(2, "0");

/** An ISO instant as the value of a `datetime-local` input (the browser's own time zone). */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const time = new Date(iso);
  if (Number.isNaN(time.getTime())) return "";
  return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}T${pad(time.getHours())}:${pad(time.getMinutes())}`;
}

/** The value of a `datetime-local` input (the browser's own time zone) as an ISO instant; blank or invalid -> null. */
export function fromLocalInput(value: string): string | null {
  if (value.trim() === "") return null;
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
}

const STATUS_LABELS: Record<BannerStatus, string> = {
  visible: "No ar",
  scheduled: "Agendado",
  ended: "Encerrado",
  off: "Desligado",
};

export const bannerStatusLabel = (status: BannerStatus): string => STATUS_LABELS[status];
