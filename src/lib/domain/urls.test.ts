import { afterEach, describe, expect, it, vi } from "vitest";
import { buildOrderTrackingUrl, isHttpsUrl, isImageUrl, normalizeHostnameInput, parseHttpsOrigin, platformAddressLabel, previewBaseUrl, storefrontBaseUrl, trackingUrlConfigFromEnv, withPreviewToken } from "./urls";

afterEach(() => vi.unstubAllEnvs());

describe("buildOrderTrackingUrl", () => {
  const token = "tok_abc123";

  it("prefers the active custom domain of the store", () => {
    expect(buildOrderTrackingUrl({ token, storeSlug: "loja", customDomain: "compras.exemplo.com.br" }, { storefrontUrl: "https://plataforma.com" })).toBe(
      "https://compras.exemplo.com.br/pedido/tok_abc123",
    );
  });

  it("has no platform subdomain: without a custom domain the link is under the storefront path", () => {
    expect(buildOrderTrackingUrl({ token, storeSlug: "loja" }, { storefrontUrl: "https://plataforma.com" })).toBe("https://plataforma.com/loja/pedido/tok_abc123");
  });

  it("falls back to platform path mode with the store slug", () => {
    expect(buildOrderTrackingUrl({ token, storeSlug: "loja" }, { storefrontUrl: "https://plataforma.com/" })).toBe("https://plataforma.com/loja/pedido/tok_abc123");
  });

  it("supports a custom order path and encodes the token", () => {
    expect(buildOrderTrackingUrl({ token: "a/b c", storeSlug: "loja" }, { storefrontUrl: "https://p.com", orderPath: "/orders/{token}" })).toBe("https://p.com/loja/orders/a%2Fb%20c");
  });

  it("returns null when nothing is configured", () => {
    expect(buildOrderTrackingUrl({ token, storeSlug: "loja" }, {})).toBeNull();
    expect(buildOrderTrackingUrl({ token, storeSlug: "loja" }, { storefrontUrl: "  " })).toBeNull();
  });
});

describe("storefront preview URLs", () => {
  it("previews on the platform address when one is configured, using the custom domain only as a fallback", () => {
    const input = { storeSlug: "loja", customDomain: "compras.exemplo.com.br" };
    expect(previewBaseUrl(input, { storefrontUrl: "https://plataforma.com" })).toBe("https://plataforma.com/loja");
    expect(previewBaseUrl(input, {})).toBe("https://compras.exemplo.com.br");
    expect(previewBaseUrl({ storeSlug: "loja" }, {})).toBeNull();
  });

  it("resolves the store address like customer links (custom domain, then storefront path)", () => {
    expect(storefrontBaseUrl({ storeSlug: "loja", customDomain: "compras.exemplo.com.br" }, { storefrontUrl: "https://plataforma.com" })).toBe("https://compras.exemplo.com.br");
    expect(storefrontBaseUrl({ storeSlug: "loja" }, { storefrontUrl: "https://plataforma.com/" })).toBe("https://plataforma.com/loja");
    expect(storefrontBaseUrl({ storeSlug: "loja" }, {})).toBeNull();
  });

  it("shows the platform address without scheme (path mode), or null when unconfigured", () => {
    expect(platformAddressLabel("loja", { storefrontUrl: "https://ponteguai.com.br/" })).toBe("ponteguai.com.br/loja");
    expect(platformAddressLabel("loja", {})).toBeNull();
  });

  it("appends the preview token as ?preview= (keeping the store path, encoding the token)", () => {
    expect(withPreviewToken("https://plataforma.com/loja", "abc.DEF-123_x")).toBe("https://plataforma.com/loja?preview=abc.DEF-123_x");
    expect(withPreviewToken("https://compras.exemplo.com.br", "tok")).toBe("https://compras.exemplo.com.br/?preview=tok");
    expect(withPreviewToken("https://plataforma.com/loja", "a b&c")).toBe("https://plataforma.com/loja?preview=a+b%26c");
    expect(withPreviewToken("https://plataforma.com/loja?x=1", "t")).toBe("https://plataforma.com/loja?x=1&preview=t");
  });

  it("keeps order tracking links unchanged by the refactor", () => {
    expect(buildOrderTrackingUrl({ token: "t", storeSlug: "loja", customDomain: "a.com" }, {})).toBe("https://a.com/pedido/t");
  });
});

describe("URL validators", () => {
  it("accepts only https URLs without credentials", () => {
    expect(isHttpsUrl("https://cdn.exemplo.com/a.png")).toBe(true);
    expect(isHttpsUrl("http://cdn.exemplo.com/a.png")).toBe(false);
    expect(isHttpsUrl("https://user:pass@exemplo.com")).toBe(false);
    expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpsUrl("nope")).toBe(false);
  });

  it("accepts image URLs the API accepts: https, plus http on localhost in development only", () => {
    expect(isImageUrl("https://cdn.exemplo.com/a.png", false)).toBe(true);
    expect(isImageUrl("http://localhost:3401/v1/dev-uploads/t/s/product/u.png", false)).toBe(false);
    expect(isImageUrl("http://localhost:3401/v1/dev-uploads/t/s/product/u.png", true)).toBe(true);
    expect(isImageUrl("http://127.0.0.1:3401/x.png", true)).toBe(true);
    expect(isImageUrl("http://cdn.exemplo.com/a.png", true)).toBe(false);
    expect(isImageUrl("http://user:pw@localhost/x.png", true)).toBe(false);
    expect(isImageUrl("javascript:alert(1)", true)).toBe(false);
    expect(isImageUrl("nope", true)).toBe(false);
  });

  it("reads the storefront settings from an env object, or from the literal process.env names", () => {
    expect(trackingUrlConfigFromEnv({ NEXT_PUBLIC_STOREFRONT_URL: "https://a.com", NEXT_PUBLIC_STOREFRONT_SUBDOMAIN_DOMAIN: "legacy.com", NEXT_PUBLIC_STOREFRONT_ORDER_PATH: "/p/{token}" } as unknown as NodeJS.ProcessEnv)).toEqual({
      storefrontUrl: "https://a.com",
      orderPath: "/p/{token}",
    });
    vi.stubEnv("NEXT_PUBLIC_STOREFRONT_URL", "https://vitrine.test");
    expect(trackingUrlConfigFromEnv().storefrontUrl).toBe("https://vitrine.test");
  });

  it("normalizes plain https origins and rejects the rest", () => {
    expect(parseHttpsOrigin("https://Minha-Loja.vercel.app/")).toBe("https://minha-loja.vercel.app");
    expect(parseHttpsOrigin("https://loja.com:8443")).toBe("https://loja.com:8443");
    expect(parseHttpsOrigin("https://loja.com/caminho")).toBeNull();
    expect(parseHttpsOrigin("https://loja.com?x=1")).toBeNull();
    expect(parseHttpsOrigin("http://loja.com")).toBeNull();
    expect(parseHttpsOrigin("loja.com")).toBeNull();
  });

  it("cleans a hostname typed with scheme, path or trailing dot", () => {
    expect(normalizeHostnameInput(" HTTPS://Loja.Exemplo.com.br/produtos ")).toBe("loja.exemplo.com.br");
    expect(normalizeHostnameInput("loja.exemplo.com.br.")).toBe("loja.exemplo.com.br");
  });
});
