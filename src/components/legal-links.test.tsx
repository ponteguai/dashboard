import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LegalLinks, SignUpConsent } from "@/components/layout/legal-links";
import { RESERVED_SLUGS } from "@/lib/domain/slug";
import { legalUrl } from "@/lib/domain/legal";

afterEach(() => vi.unstubAllEnvs());

describe("legalUrl", () => {
  it("is the page at the root of the platform host, whatever path or trailing slash the storefront URL has", () => {
    expect(legalUrl("privacidade", "https://ponteguai.com.br")).toBe("https://ponteguai.com.br/privacidade");
    expect(legalUrl("termos", " https://www.ponteguai.com.br/loja/ ")).toBe("https://www.ponteguai.com.br/termos");
    expect(legalUrl("termos", "http://localhost:3002")).toBe("http://localhost:3002/termos");
  });

  it("is null without a usable storefront URL", () => {
    // `undefined` falls back to the environment variable, which CI sets: make "not configured" explicit
    vi.stubEnv("NEXT_PUBLIC_STOREFRONT_URL", "");
    for (const value of [undefined, "", "   ", "not a url", "javascript:alert(1)", "ftp://x.com"]) expect(legalUrl("privacidade", value), String(value)).toBeNull();
  });

  it("reads the environment variable when no URL is passed", () => {
    vi.stubEnv("NEXT_PUBLIC_STOREFRONT_URL", "https://ponteguai.com.br");
    expect(legalUrl("termos")).toBe("https://ponteguai.com.br/termos");
  });

  it("never lets a store take the slug of a legal page", () => {
    expect(RESERVED_SLUGS.has("privacidade")).toBe(true);
    expect(RESERVED_SLUGS.has("termos")).toBe(true);
  });
});

describe("legal links in the panel", () => {
  it("link both pages on the storefront URL, in a new tab", () => {
    vi.stubEnv("NEXT_PUBLIC_STOREFRONT_URL", "https://ponteguai.com.br");
    const html = renderToStaticMarkup(<LegalLinks />);
    expect(html).toContain('href="https://ponteguai.com.br/privacidade"');
    expect(html).toContain('href="https://ponteguai.com.br/termos"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain(">Privacidade<");
  });

  it("the sign-up sentence names the terms and the privacy policy", () => {
    vi.stubEnv("NEXT_PUBLIC_STOREFRONT_URL", "https://ponteguai.com.br");
    const html = renderToStaticMarkup(<SignUpConsent />);
    expect(html).toContain("Ao criar uma conta, você concorda com os");
    expect(html).toContain('href="https://ponteguai.com.br/termos"');
    expect(html).toContain('href="https://ponteguai.com.br/privacidade"');
  });

  it("render nothing when the storefront URL is not configured", () => {
    vi.stubEnv("NEXT_PUBLIC_STOREFRONT_URL", "");
    expect(renderToStaticMarkup(<LegalLinks />)).toBe("");
    expect(renderToStaticMarkup(<SignUpConsent />)).toBe("");
  });
});
