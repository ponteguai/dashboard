import type { Carrier, ShipmentEvent } from "@/lib/api/types";
import { isHttpsUrl } from "./urls";

/** Value of the carrier select for "Outra" (a free-text name; the API does not validate those). */
export const OTHER_CARRIER = "";

/** `outro` is the catalog's own "other": never validated, so it behaves like free text. */
const NEVER_VALIDATED = new Set(["outro"]);

export interface CarrierOption {
  value: string;
  label: string;
}

/** The select options: every known carrier, then "Outra (digitar o nome)". */
export function carrierOptions(carriers: readonly Carrier[]): CarrierOption[] {
  return [
    ...carriers.filter((carrier) => !NEVER_VALIDATED.has(carrier.code)).map((carrier) => ({ value: carrier.code, label: carrier.displayName })),
    { value: OTHER_CARRIER, label: "Outra (digitar o nome)" },
  ];
}

/** The select value for a stored shipment: its catalog code when known, else "Outra". */
export function carrierSelection(shipment: { carrierCode?: string | null }, carriers: readonly Carrier[]): string {
  const code = shipment.carrierCode ?? "";
  return carriers.some((carrier) => carrier.code === code && !NEVER_VALIDATED.has(code)) ? code : OTHER_CARRIER;
}

/** True when the carrier's pattern is written with capitals only: the API upper-cases such codes before checking. */
export function usesUppercase(pattern: string | null): boolean {
  return pattern !== null && /A-Z/.test(pattern) && !/a-z/.test(pattern);
}

/** What the API will store: spaces removed, upper-cased where the carrier uses capitals. */
export function normalizeTrackingCode(raw: string, carrier: Pick<Carrier, "codePattern"> | null): string {
  const compact = raw.replace(/\s+/g, "");
  return carrier && usesUppercase(carrier.codePattern) ? compact.toUpperCase() : compact;
}

export type TrackingCheck =
  | { state: "empty" }
  | { state: "unchecked"; normalized: string }
  | { state: "ok"; normalized: string }
  | { state: "mismatch"; normalized: string; example: string | null; carrierName: string };

/** Compares a typed tracking code with the carrier's format (the same rule the API applies; the API is the judge). */
export function checkTrackingCode(raw: string, carrier: Carrier | null): TrackingCheck {
  if (raw.trim() === "") return { state: "empty" };
  if (!carrier || NEVER_VALIDATED.has(carrier.code) || !carrier.codePattern) return { state: "unchecked", normalized: normalizeTrackingCode(raw, carrier) };
  const normalized = normalizeTrackingCode(raw, carrier);
  let matches: boolean;
  try {
    matches = new RegExp(carrier.codePattern).test(normalized);
  } catch {
    return { state: "unchecked", normalized };
  }
  return matches ? { state: "ok", normalized } : { state: "mismatch", normalized, example: carrier.codeExample, carrierName: carrier.displayName };
}

/** Carrier tracking page as an external link: https only (a stored URL is never trusted to be safe to open). */
export function safeTrackingUrl(url: string | null | undefined): string | null {
  return url && isHttpsUrl(url) ? url : null;
}

// ---------------------------------------------------------------- timeline

export interface EventSource {
  label: string;
  /** Manual entries are typed by the team; the rest come from a carrier (webhook or polling). */
  automatic: boolean;
}

/** `manual`, `carrier:<code>` (polled) or `webhook:<code>` -> a pt-BR label. */
export function eventSource(source: string, carriers: readonly Carrier[] = []): EventSource {
  if (source === "manual") return { label: "Manual", automatic: false };
  const [kind, code = ""] = source.split(":");
  const name = carriers.find((carrier) => carrier.code === code)?.displayName ?? code;
  if (kind === "carrier" || kind === "webhook") return { label: name ? `Transportadora (${name})` : "Transportadora", automatic: true };
  return { label: source, automatic: false };
}

/** Newest first; ties keep the API order. */
export function sortEvents(events: readonly ShipmentEvent[]): ShipmentEvent[] {
  return [...events].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
}

/**
 * `datetime-local` value (`2026-12-07T14:30`) -> ISO instant, or undefined when blank/invalid (the API then uses "now").
 * The value is read as Brasília time (UTC-3, no daylight saving since 2019): the server may run in any time zone.
 */
export function localDateTimeToIso(value: string | undefined | null): string | undefined {
  const text = value?.trim();
  if (!text || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(text)) return undefined;
  const date = new Date(`${text.length === 16 ? `${text}:00` : text}-03:00`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}
