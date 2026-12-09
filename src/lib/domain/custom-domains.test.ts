import { describe, expect, it } from "vitest";
import type { StoreDomain } from "@/lib/api/types";
import { PENDING_LONG_MS, dnsSteps, isApexHostname, isPendingForLong, purposeText, statusReasonText, verifyOutcomeMessage } from "./custom-domains";

const CNAME = { type: "CNAME", host: "www.exemplo.com.br", value: "cname.vercel-dns.com", purpose: "Points the subdomain to your store" } as const;
const A = { type: "A", host: "exemplo.com.br", value: "76.76.21.21", purpose: "Points the root domain to your store" } as const;
const TXT = { type: "TXT", host: "_vercel.exemplo.com.br", value: "vc-domain-verify=exemplo.com.br,abc", purpose: "Proves you own this domain (it is already in use on Vercel); can be removed once the domain is active" } as const;

describe("isApexHostname", () => {
  it("tells a registered domain from a subdomain, including .com.br style suffixes", () => {
    expect(isApexHostname("exemplo.com")).toBe(true);
    expect(isApexHostname("exemplo.com.br")).toBe(true);
    expect(isApexHostname("EXEMPLO.COM.BR.")).toBe(true);
    expect(isApexHostname("www.exemplo.com")).toBe(false);
    expect(isApexHostname("www.exemplo.com.br")).toBe(false);
    expect(isApexHostname("loja.shop.exemplo.com.br")).toBe(false);
    expect(isApexHostname("localhost")).toBe(false);
  });
});

describe("dnsSteps", () => {
  it("puts the TXT ownership challenge first and the routing records second", () => {
    const steps = dnsSteps({ hostname: "exemplo.com.br", dnsInstructions: [A, TXT] });
    expect(steps.map((step) => step.kind)).toEqual(["ownership", "routing"]);
    expect(steps[0]!.records).toEqual([TXT]);
    expect(steps[1]!.records).toEqual([A]);
  });

  it("explains an apex (A record, CNAME flattening) and a subdomain (CNAME) differently", () => {
    const apex = dnsSteps({ hostname: "exemplo.com.br", dnsInstructions: [A] })[0]!;
    expect(apex.description).toMatch(/domínio raiz.*registro A.*CNAME flattening/);
    const sub = dnsSteps({ hostname: "www.exemplo.com.br", dnsInstructions: [CNAME] })[0]!;
    expect(sub.description).toMatch(/subdomínio.*CNAME/);
  });

  it("returns no steps without instructions (failed domains, or before the first verify)", () => {
    expect(dnsSteps({ hostname: "exemplo.com.br", dnsInstructions: [] })).toEqual([]);
  });
});

describe("isPendingForLong", () => {
  const created = "2026-12-08T10:00:00.000Z";
  const at = (ms: number) => Date.parse(created) + ms;

  it("is true only for pending domains older than one hour", () => {
    expect(isPendingForLong({ status: "pending", createdAt: created }, at(PENDING_LONG_MS - 1))).toBe(false);
    expect(isPendingForLong({ status: "pending", createdAt: created }, at(PENDING_LONG_MS))).toBe(true);
    expect(isPendingForLong({ status: "active", createdAt: created }, at(PENDING_LONG_MS * 5))).toBe(false);
    expect(isPendingForLong({ status: "failed", createdAt: created }, at(PENDING_LONG_MS * 5))).toBe(false);
  });

  it("ignores an unreadable date and the server render (now = 0)", () => {
    expect(isPendingForLong({ status: "pending", createdAt: "not a date" }, at(PENDING_LONG_MS * 5))).toBe(false);
    expect(isPendingForLong({ status: "pending", createdAt: created }, 0)).toBe(false);
  });
});

describe("statusReasonText and purposeText", () => {
  it("translates the sanitized reasons the API sends", () => {
    expect(statusReasonText(null)).toBeNull();
    expect(statusReasonText("DNS for loja.cliente.com.br does not point to the store yet: add the record below (it can take a while to propagate)", "loja.cliente.com.br")).toMatch(/^O DNS de loja\.cliente\.com\.br ainda não aponta/);
    expect(statusReasonText("Ownership verification required: add the TXT record below, then check again")).toMatch(/registro TXT/);
    expect(statusReasonText("The TXT record was not found yet: add it at your DNS provider and check again once it has propagated")).toMatch(/ainda não foi encontrado/);
    expect(statusReasonText("This is not a valid domain name for a store")).toMatch(/nome de domínio válido/);
    expect(statusReasonText("This domain belongs to another account and cannot be added without proving ownership: contact support")).toMatch(/outra conta/);
    expect(statusReasonText("Domains are now hosted on Vercel: press verify to attach this domain and get the DNS records to set")).toMatch(/Verificar/);
    expect(statusReasonText("something new")).toBeNull();
  });

  it("translates the record purposes and keeps unknown ones", () => {
    expect(purposeText("Points the subdomain to your store")).toBe("Aponta o subdomínio para a loja.");
    expect(purposeText("Points the root domain to your store")).toBe("Aponta o domínio raiz para a loja.");
    expect(purposeText(TXT.purpose)).toMatch(/^Prova que o domínio é seu/);
    expect(purposeText("Something else")).toBe("Something else");
  });
});

describe("verifyOutcomeMessage", () => {
  const base = { hostname: "www.exemplo.com.br" } satisfies Pick<StoreDomain, "hostname">;

  it("says what happened for each status", () => {
    expect(verifyOutcomeMessage({ ...base, status: "active", statusReason: null })).toBe("Domínio verificado e ativo.");
    expect(verifyOutcomeMessage({ ...base, status: "pending", statusReason: "DNS for www.exemplo.com.br does not point to the store yet: add the record below" })).toMatch(/ainda não aponta para a loja/);
    expect(verifyOutcomeMessage({ ...base, status: "pending", statusReason: null })).toMatch(/Ainda pendente/);
    expect(verifyOutcomeMessage({ ...base, status: "failed", statusReason: "This is not a valid domain name for a store" })).toMatch(/nome de domínio válido/);
    expect(verifyOutcomeMessage({ ...base, status: "failed", statusReason: null })).toMatch(/recusado/);
  });
});
