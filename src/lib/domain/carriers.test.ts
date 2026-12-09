import { describe, expect, it } from "vitest";
import type { Carrier, ShipmentEvent } from "@/lib/api/types";
import {
  carrierOptions,
  carrierSelection,
  checkTrackingCode,
  eventSource,
  localDateTimeToIso,
  normalizeTrackingCode,
  OTHER_CARRIER,
  safeTrackingUrl,
  sortEvents,
  usesUppercase,
} from "./carriers";

const carrier = (over: Partial<Carrier>): Carrier => ({
  code: "correios",
  displayName: "Correios",
  trackingUrlTemplate: "https://rastreamento.correios.com.br/app/index.php?objetos={code}",
  landingPageUrl: "https://rastreamento.correios.com.br/",
  codePattern: "^[A-Z]{2}[0-9]{9}[A-Z]{2}$",
  codeExample: "AB123456789BR",
  capabilities: { fetchTrackingEvents: false, webhook: false },
  ...over,
});
const CORREIOS = carrier({});
const JADLOG = carrier({ code: "jadlog", displayName: "Jadlog", codePattern: "^[0-9]{10,14}$", codeExample: "10000000000000" });
const OUTRO = carrier({ code: "outro", displayName: "Outro", codePattern: null, codeExample: null });
const NO_RULE = carrier({ code: "dhl", displayName: "DHL", codePattern: null, codeExample: null });

describe("carrier select", () => {
  it("lists the catalog and ends with 'Outra' (free text); the catalog's own 'outro' is folded into it", () => {
    const options = carrierOptions([CORREIOS, JADLOG, OUTRO]);
    expect(options.map((option) => option.label)).toEqual(["Correios", "Jadlog", "Outra (digitar o nome)"]);
    expect(options.at(-1)?.value).toBe(OTHER_CARRIER);
    expect(carrierOptions([])).toEqual([{ value: "", label: "Outra (digitar o nome)" }]);
  });

  it("selects the stored code when known, else 'Outra'", () => {
    expect(carrierSelection({ carrierCode: "jadlog" }, [CORREIOS, JADLOG])).toBe("jadlog");
    expect(carrierSelection({ carrierCode: "sumiu" }, [CORREIOS, JADLOG])).toBe(OTHER_CARRIER);
    expect(carrierSelection({ carrierCode: "outro" }, [OUTRO])).toBe(OTHER_CARRIER);
    expect(carrierSelection({ carrierCode: null }, [CORREIOS])).toBe(OTHER_CARRIER);
    expect(carrierSelection({}, [])).toBe(OTHER_CARRIER);
  });
});

describe("tracking code normalization and check", () => {
  it("upper-cases only where the carrier's pattern is written with capitals, and removes spaces", () => {
    expect(usesUppercase("^[A-Z]{2}[0-9]{9}[A-Z]{2}$")).toBe(true);
    expect(usesUppercase("^[0-9]{10,14}$")).toBe(false);
    expect(usesUppercase("^[A-Za-z0-9]+$")).toBe(false);
    expect(usesUppercase(null)).toBe(false);
    expect(normalizeTrackingCode(" ab 123 456 789 br ", CORREIOS)).toBe("AB123456789BR");
    expect(normalizeTrackingCode("1000 0000 000000", JADLOG)).toBe("10000000000000");
    expect(normalizeTrackingCode("abc 123", null)).toBe("abc123");
  });

  it("accepts a code in the carrier's format (after normalizing)", () => {
    expect(checkTrackingCode("ab123456789br", CORREIOS)).toEqual({ state: "ok", normalized: "AB123456789BR" });
    expect(checkTrackingCode("10000000000000", JADLOG)).toEqual({ state: "ok", normalized: "10000000000000" });
  });

  it("flags a mismatch with the carrier's name and example (the operator may still use it)", () => {
    expect(checkTrackingCode("123", CORREIOS)).toEqual({ state: "mismatch", normalized: "123", example: "AB123456789BR", carrierName: "Correios" });
    expect(checkTrackingCode("AB123456789BR", JADLOG)).toMatchObject({ state: "mismatch", carrierName: "Jadlog" });
  });

  it("does not judge free text, 'outro', carriers without a rule or broken patterns", () => {
    expect(checkTrackingCode("qualquer coisa", null)).toEqual({ state: "unchecked", normalized: "qualquercoisa" });
    expect(checkTrackingCode("x1", OUTRO)).toMatchObject({ state: "unchecked" });
    expect(checkTrackingCode("x1", NO_RULE)).toMatchObject({ state: "unchecked" });
    expect(checkTrackingCode("x1", carrier({ codePattern: "([" }))).toMatchObject({ state: "unchecked" });
    expect(checkTrackingCode("   ", CORREIOS)).toEqual({ state: "empty" });
  });
});

describe("tracking link", () => {
  it("opens only https URLs", () => {
    expect(safeTrackingUrl("https://rastreamento.correios.com.br/app/index.php?objetos=AB123456789BR")).toContain("https://");
    for (const bad of ["javascript:alert(1)", "http://insecure.example/x", "data:text/html,x", "", null, undefined, "not a url"]) expect(safeTrackingUrl(bad as string | null)).toBeNull();
  });
});

describe("timeline", () => {
  const event = (id: string, occurredAt: string, over: Partial<ShipmentEvent> = {}): ShipmentEvent => ({
    id,
    shipmentId: "s",
    occurredAt,
    status: null,
    description: "x",
    location: null,
    source: "manual",
    externalId: null,
    visibleToBuyer: true,
    createdAt: occurredAt,
    ...over,
  });

  it("labels the source: manual vs the carrier (webhook or polling), with the carrier's name when known", () => {
    expect(eventSource("manual")).toEqual({ label: "Manual", automatic: false });
    expect(eventSource("webhook:correios", [CORREIOS])).toEqual({ label: "Transportadora (Correios)", automatic: true });
    expect(eventSource("carrier:jadlog", [CORREIOS])).toEqual({ label: "Transportadora (jadlog)", automatic: true });
    expect(eventSource("carrier:")).toEqual({ label: "Transportadora", automatic: true });
    expect(eventSource("something-else")).toEqual({ label: "something-else", automatic: false });
  });

  it("sorts newest first without touching the input", () => {
    const events = [event("a", "2026-12-01T10:00:00Z"), event("b", "2026-12-03T10:00:00Z"), event("c", "2026-12-02T10:00:00Z")];
    expect(sortEvents(events).map((entry) => entry.id)).toEqual(["b", "c", "a"]);
    expect(events.map((entry) => entry.id)).toEqual(["a", "b", "c"]);
  });

  it("reads a datetime-local value as Brasília time (UTC-3), whatever the server's zone", () => {
    expect(localDateTimeToIso("2026-12-07T14:30")).toBe("2026-12-07T17:30:00.000Z");
    expect(localDateTimeToIso("2026-12-07T14:30:15")).toBe("2026-12-07T17:30:15.000Z");
    for (const bad of ["", "  ", undefined, null, "07/12/2026 14:30", "2026-13-40T10:00", "2026-12-07"]) expect(localDateTimeToIso(bad as string)).toBeUndefined();
  });
});
