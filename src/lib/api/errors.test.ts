import { describe, expect, it } from "vitest";
import { ApiError, CONFLICT_MESSAGES, DOMAIN_RATE_LIMITED, apiFieldErrors, errorFromResponse, friendlyError, isApiError, translateApiMessage } from "./errors";
import { buildApiUrl } from "./url";

describe("errorFromResponse", () => {
  it("reads the API error envelope", () => {
    const error = errorFromResponse(409, JSON.stringify({ error: { code: "conflict", message: "slug taken" } }));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: "conflict", message: "slug taken" });
    expect(isApiError(error)).toBe(true);
  });

  it("keeps error.details (the suspension reason) and ignores a malformed one", () => {
    const suspended = errorFromResponse(403, JSON.stringify({ error: { code: "tenant_suspended", message: "m", details: { reason: "Fraude", suspendedAt: "2026-12-07T15:00:00.000Z" } } }));
    expect(suspended.details).toEqual({ reason: "Fraude", suspendedAt: "2026-12-07T15:00:00.000Z" });
    expect(errorFromResponse(403, JSON.stringify({ error: { code: "x", message: "m", details: "text" } })).details).toBeNull();
    expect(errorFromResponse(403, JSON.stringify({ error: { code: "x", message: "m", details: ["a"] } })).details).toBeNull();
    expect(errorFromResponse(500, "oops").details).toBeNull();
  });

  it("tolerates non-JSON and malformed bodies", () => {
    expect(errorFromResponse(502, "<html>Bad gateway</html>")).toMatchObject({ status: 502, code: "http_error", message: "HTTP 502", retryAfterSeconds: null });
    expect(errorFromResponse(500, JSON.stringify({ error: {} }))).toMatchObject({ code: "http_error", message: "HTTP 500" });
    expect(errorFromResponse(500, "")).toMatchObject({ code: "http_error" });
    expect(errorFromResponse(429, "busy", 9)).toMatchObject({ status: 429, retryAfterSeconds: 9 });
  });
});

describe("friendlyError", () => {
  const make = (status: number, code: string, message: string) => new ApiError(status, code, message);

  it("uses the meaning the action gives to a 409, never one global text", () => {
    const slug = make(409, "conflict", 'slug "loja" is already in use');
    const sku = make(409, "conflict", 'sku "ABC" already exists');
    const host = make(409, "conflict", 'hostname "a.com" is already in use');
    const member = make(409, "conflict", "this person is already a member");

    expect(friendlyError(slug, { conflict: CONFLICT_MESSAGES.storeSlug }).message).toBe("Esse endereço da loja (slug) já está em uso. Escolha outro.");
    expect(friendlyError(sku, { conflict: CONFLICT_MESSAGES.productSku }).message).toBe("Já existe um produto com esse SKU.");
    expect(friendlyError(host, { conflict: CONFLICT_MESSAGES.domain }).message).toBe("Esse domínio já está cadastrado.");
    expect(friendlyError(member, { conflict: CONFLICT_MESSAGES.member }).message).toBe("Essa pessoa já é membro ou já foi convidada.");
    // The same API text ("already in use") must not leak a domain message into a store-slug conflict
    expect(friendlyError(slug, { conflict: CONFLICT_MESSAGES.storeSlug }).message).not.toMatch(/domínio/);
    expect(friendlyError(slug, { conflict: CONFLICT_MESSAGES.storeSlug }).detail).toBeUndefined();
  });

  it("falls back to a neutral conflict text when the action gave no context, and ignores context for other errors", () => {
    const slug = make(409, "conflict", 'hostname "a.com" is already in use');
    expect(friendlyError(slug)).toEqual({ message: "Já existe um registro com esses dados.", detail: 'hostname "a.com" is already in use' });
    expect(friendlyError(make(404, "not_found", "x"), { conflict: CONFLICT_MESSAGES.domain }).message).toBe("Registro não encontrado.");
  });

  it("maps every API error code to a pt-BR message", () => {
    expect(friendlyError(make(400, "validation_error", "x")).message).toMatch(/Dados inválidos/);
    expect(friendlyError(make(401, "unauthenticated", "x")).message).toMatch(/sessão expirou/);
    expect(friendlyError(make(402, "plan_limit_reached", "x")).message).toMatch(/limite do seu plano/);
    expect(friendlyError(make(403, "forbidden", "x")).message).toMatch(/permissão/);
    expect(friendlyError(make(404, "not_found", "x")).message).toMatch(/não encontrado/);
    expect(friendlyError(make(409, "conflict", "x")).message).toMatch(/Já existe/);
    expect(friendlyError(make(422, "business_rule_violation", "x")).message).toMatch(/não é permitida/);
    expect(friendlyError(make(502, "gateway_error", "x")).message).toMatch(/provedor externo/);
    expect(friendlyError(make(0, "network_error", "x")).message).toMatch(/conectar/);
    expect(friendlyError(make(0, "timeout", "x")).message).toMatch(/demorou/);
  });

  it("falls back to the HTTP status for unknown codes", () => {
    expect(friendlyError(make(403, "http_error", "Forbidden")).message).toMatch(/permissão/);
    expect(friendlyError(make(500, "weird", "boom")).message).toMatch(/erro inesperado/);
  });

  it("keeps the English API detail only where it helps", () => {
    expect(friendlyError(make(400, "validation_error", "sku must be unique-ish")).detail).toBe("sku must be unique-ish");
    expect(friendlyError(make(403, "forbidden", "nope")).detail).toBeUndefined();
  });

  it("translates known business rule messages", () => {
    const error = make(422, "business_rule_violation", "a carrier is required before marking a shipment as posted");
    expect(friendlyError(error)).toEqual({ message: "Informe a transportadora antes de marcar o envio como postado." });
    expect(translateApiMessage("item abc: requested 5 but only 2 remaining")).toBe("Quantidade acima do disponível: pediu 5, restam 2.");
    expect(translateApiMessage("Invitation is invalid or has expired")).toBe("Convite inválido, expirado ou já utilizado.");
    expect(translateApiMessage("something else entirely")).toBeNull();
  });

  it("translates the customer privacy (LGPD) refusals, and does not mistake the customer's name for the company's", () => {
    const message = (status: number, code: string, text: string) => friendlyError(make(status, code, text));
    expect(message(400, "validation_error", "confirmName does not match the name of the customer")).toEqual({ message: "O nome digitado não é exatamente o nome do cliente." });
    expect(message(400, "validation_error", "confirmName must be the exact name of the customer")).toEqual({ message: "O nome digitado não é exatamente o nome do cliente." });
    expect(message(400, "validation_error", "confirmName does not match the tenant name").message).toMatch(/da empresa/);
    expect(message(422, "business_rule_violation", "the customer has 1 order(s) in progress: complete or cancel them before erasing the data").message).toBe(
      "Este cliente tem 1 pedido em andamento. Conclua ou cancele esse pedido antes de remover os dados.",
    );
    expect(message(422, "business_rule_violation", "the customer has 3 order(s) in progress: complete or cancel them before erasing the data").message).toBe(
      "Este cliente tem 3 pedidos em andamento. Conclua ou cancele esses pedidos antes de remover os dados.",
    );
    expect(message(422, "business_rule_violation", "the personal data of this customer was already erased").message).toBe("Os dados pessoais deste cliente já foram removidos.");
    expect(message(422, "business_rule_violation", "the personal data of this customer was erased: there is nothing to export").message).toMatch(/não há o que exportar/);
    expect(message(422, "business_rule_violation", "the personal data of this customer was erased: it cannot be edited").message).toMatch(/não pode mais ser editado/);
  });

  it("translates the plan limit messages of every limited resource, keeping the plan name and number", () => {
    const limit = (text: string) => friendlyError(make(402, "plan_limit_reached", text)).message;
    expect(limit("the Free plan allows 1 WhatsApp number: upgrade to connect more")).toBe("O plano Free permite 1 número de WhatsApp. Faça upgrade para ter mais.");
    expect(limit("the Pro plan allows 3 AI agents: upgrade to add more")).toBe("O plano Pro permite 3 agentes de IA. Faça upgrade para ter mais.");
    expect(limit("the Pro plan allows 2 team members: upgrade to add more")).toBe("O plano Pro permite 2 membros da equipe. Faça upgrade para ter mais.");
    expect(limit("the Free plan allows 1 store: upgrade to add more")).toBe("O plano Free permite 1 loja. Faça upgrade para ter mais.");
  });

  it("maps the API's theme paths to the editor's dotted keys with pt-BR text", () => {
    expect(apiFieldErrors("theme.hero.headline: at most 80 characters")).toEqual({ "hero.headline": "use no máximo 80 caracteres." });
    expect(apiFieldErrors("theme.palette.primary: must look like #1a2b3c")).toEqual({ "palette.primary": "use o formato #rrggbb (ex.: #1a2b3c)." });
    expect(apiFieldErrors("theme.benefits.2.title: required")).toEqual({ "benefits.2.title": "campo obrigatório." });
    expect(apiFieldErrors("theme.fontPair: Invalid option: expected one of")).toEqual({ fontPair: "valor não permitido." });
    expect(apiFieldErrors("theme.(root): Unrecognized key")).toBeUndefined();
    expect(apiFieldErrors("shippingAddress.postalCode must have 8 digits (CEP)")).toEqual({ postalCode: "CEP: informe os 8 dígitos." });
    expect(friendlyError(make(400, "validation_error", "theme.hero.headline: at most 80 characters")).message).toBe("O design tem campos inválidos. Revise os campos destacados.");
  });
});

describe("friendly messages for rate limits, outages and image uploads", () => {
  const message = (status: number, code: string, text: string, retryAfter: number | null = null) => friendlyError(new ApiError(status, code, text, retryAfter)).message;

  it("429 says how long to wait when Retry-After came along (seconds, or minutes for long waits)", () => {
    expect(message(429, "rate_limited", "too many upload requests", 1)).toBe("Muitas tentativas em pouco tempo. Tente novamente em 1 segundo.");
    expect(message(429, "rate_limited", "too many upload requests", 20)).toBe("Muitas tentativas em pouco tempo. Tente novamente em 20 segundos.");
    expect(message(429, "rate_limited", "x", 180)).toBe("Muitas tentativas em pouco tempo. Tente novamente em 3 minutos.");
    expect(message(429, "rate_limited", "x")).toBe("Muitas tentativas em pouco tempo. Aguarde um instante e tente novamente.");
    expect(message(429, "http_error", "HTTP 429", 5)).toContain("5 segundos");
  });

  it("503 is a temporary outage; an unconfigured storage points to the URL fallback", () => {
    expect(message(503, "service_unavailable", "something")).toBe("O serviço está temporariamente indisponível. Tente novamente em instantes.");
    expect(message(503, "service_unavailable", "image uploads are not configured on this server")).toMatch(/não está configurado.*URL da imagem/);
    expect(message(503, "service_unavailable", "uploads are temporarily unavailable, try again in a moment")).toMatch(/temporariamente indisponível/);
    expect(message(503, "service_unavailable", "the image storage is temporarily unavailable, try again in a moment")).toMatch(/armazenamento de imagens/);
  });

  it("400 for a bad file explains type and size (with the server's limit in MB)", () => {
    expect(message(400, "validation_error", "images can have at most 5242880 bytes (5.0 MB)")).toBe("A imagem é grande demais: o máximo é 5 MB.");
    expect(message(400, "validation_error", "images can have at most 1572864 bytes (1.5 MB)")).toBe("A imagem é grande demais: o máximo é 1,5 MB.");
    expect(message(400, "validation_error", "contentType must be one of: image/jpeg, image/png")).toBe("Formato de imagem não aceito. Use JPEG, PNG, WebP ou AVIF.");
    expect(message(400, "validation_error", "sizeBytes must be a positive integer")).toBe("O arquivo está vazio.");
  });

  it("404 on the ticket (store not found) and saving images that are not ours or not uploaded", () => {
    expect(message(404, "not_found", "Store abc not found")).toBe("Registro não encontrado.");
    expect(message(400, "validation_error", "image URL does not reference an image uploaded by this account")).toMatch(/não pertence a esta conta/);
    expect(message(400, "validation_error", "image was not uploaded yet: upload it first, then save its URL")).toMatch(/ainda não foi enviada/);
  });
});

describe("custom domain errors", () => {
  const domainMessage = (status: number, code: string, text: string, retryAfter: number | null = null) =>
    friendlyError(new ApiError(status, code, text, retryAfter), { conflict: CONFLICT_MESSAGES.domain, conflictField: "hostname", rateLimited: DOMAIN_RATE_LIMITED }).message;

  it("422 when custom domains are off in this deployment (production without a Vercel project)", () => {
    expect(domainMessage(422, "business_rule_violation", "custom domains are not enabled on this deployment")).toMatch(/não estão habilitados neste ambiente/);
  });

  it("rejected hostnames (invalid, not public, the platform's own) are translated and attached to the hostname field", () => {
    expect(domainMessage(400, "validation_error", "hostname is not a valid domain name")).toBe("Domínio inválido. Use um nome como loja.exemplo.com.br.");
    expect(domainMessage(422, "business_rule_violation", "hostname must be a public domain name")).toMatch(/domínio público/);
    const platform = "ponteguai.com.br and its subdomains cannot be used as a custom domain: your store is served at ponteguai.com.br/<slug>";
    expect(domainMessage(400, "validation_error", platform)).toMatch(/^ponteguai\.com\.br e seus subdomínios não podem ser usados como domínio próprio/);
    for (const text of ["hostname is not a valid domain name", "enter only the hostname, e.g. loja.example.com (no http://, paths, ports or wildcards)", platform]) {
      expect(apiFieldErrors(text)?.hostname, text).toBeTruthy();
    }
    expect(apiFieldErrors("a store can have at most 5 domains")).toBeUndefined();
  });

  it("422 when a store mixes an external frontend and a custom domain, in either direction", () => {
    expect(domainMessage(422, "business_rule_violation", "a store with an external frontend cannot have a custom domain: remove its external frontend address first")).toMatch(/front externo.*Esvazie o endereço da loja/);
    expect(domainMessage(422, "business_rule_violation", "a store with a custom domain cannot have an external frontend: remove its custom domains first")).toMatch(/domínio personalizado.*Remova os domínios/);
  });

  it("429 from the domain provider says how long to wait; 409 is a duplicate; 502 does not leak provider details", () => {
    expect(domainMessage(429, "rate_limited", "The domain provider is limiting how many domains can be added right now: try again later", 90)).toBe(
      "O provedor de domínios está limitando novas adições no momento. Tente novamente em 90 segundos.",
    );
    expect(domainMessage(429, "rate_limited", "x")).toBe("O provedor de domínios está limitando novas adições no momento. Aguarde um instante e tente novamente.");
    expect(domainMessage(409, "conflict", 'hostname "a.b.com" is already in use')).toBe("Esse domínio já está cadastrado.");
    expect(domainMessage(502, "gateway_error", "The domain provider rejected the platform credentials: contact support")).toMatch(/problema na plataforma/);
    expect(domainMessage(502, "gateway_error", "The domain provider answered with an error (HTTP 500): try again in a moment")).toMatch(/Tente novamente em instantes/);
  });

  it("a suspended account is mapped like everywhere else", () => {
    expect(domainMessage(403, "tenant_suspended", "This account is suspended")).toMatch(/suspensa/);
  });
});

describe("buildApiUrl", () => {
  it("prefixes /v1 once and joins slashes", () => {
    expect(buildApiUrl("http://localhost:3001/", "/orders")).toBe("http://localhost:3001/v1/orders");
    expect(buildApiUrl("http://localhost:3001", "orders/1")).toBe("http://localhost:3001/v1/orders/1");
    expect(buildApiUrl("http://localhost:3001", "/v1/me")).toBe("http://localhost:3001/v1/me");
  });

  it("serializes the query without empty values", () => {
    expect(buildApiUrl("http://api", "/orders", { status: "paid", q: "", storeId: undefined, limit: 26, active: false, x: null })).toBe("http://api/v1/orders?status=paid&limit=26&active=false");
    expect(buildApiUrl("http://api", "/orders", { q: "a b&c" })).toBe("http://api/v1/orders?q=a+b%26c");
  });
});
