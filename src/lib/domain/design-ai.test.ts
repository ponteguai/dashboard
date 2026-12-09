import { describe, expect, it } from "vitest";
import { ApiError, apiFieldErrors, friendlyError } from "@/lib/api/errors";
import { designFieldErrors, progressMessage, validateSuggestInput } from "./design-ai";

const PNG = `data:image/png;base64,${Buffer.from("x".repeat(100)).toString("base64")}`;
const input = (over: Partial<Parameters<typeof validateSuggestInput>[0]> = {}) => ({ prompt: "", images: [], referenceUrl: "", count: 3, ...over });

describe("validateSuggestInput", () => {
  it("needs at least one of description, image or reference", () => {
    const result = validateSuggestInput(input());
    expect(result).toEqual({ ok: false, fieldErrors: { _form: "Descreva a loja, envie uma imagem ou informe uma URL de referência." } });
    expect(validateSuggestInput(input({ prompt: "  " })).ok).toBe(false);
  });

  it("builds the API payload with only what was given", () => {
    expect(validateSuggestInput(input({ prompt: "  loja premium  " }))).toEqual({ ok: true, input: { prompt: "loja premium", count: 3 } });
    expect(validateSuggestInput(input({ images: [PNG], referenceUrl: " https://exemplo.com.br ", count: 2 }))).toEqual({
      ok: true,
      input: { images: [PNG], referenceUrl: "https://exemplo.com.br", count: 2 },
    });
  });

  it("enforces the API limits", () => {
    expect(validateSuggestInput(input({ prompt: "x".repeat(1501) }))).toMatchObject({ ok: false, fieldErrors: { prompt: expect.stringContaining("1500") } });
    expect(validateSuggestInput(input({ prompt: "x".repeat(1500) })).ok).toBe(true);
    expect(validateSuggestInput(input({ prompt: "a", images: [PNG, PNG, PNG, PNG] }))).toMatchObject({ ok: false, fieldErrors: { images: "Envie no máximo 3 imagens." } });
    expect(validateSuggestInput(input({ prompt: "a", count: 4 }))).toMatchObject({ ok: false, fieldErrors: { count: "Escolha de 1 a 3 sugestões." } });
    expect(validateSuggestInput(input({ prompt: "a", count: 0 })).ok).toBe(false);
  });

  it("rejects non-image data, oversized images and bad reference URLs", () => {
    expect(validateSuggestInput(input({ images: ["data:text/html;base64,PHA+"] }))).toMatchObject({ ok: false, fieldErrors: { images: expect.stringContaining("Imagem 1") } });
    expect(validateSuggestInput(input({ images: ["https://evil.example/a.png"] })).ok).toBe(false);
    const big = `data:image/jpeg;base64,${Buffer.alloc(1_600_000, 1).toString("base64")}`;
    expect(validateSuggestInput(input({ images: [PNG, big] }))).toMatchObject({ ok: false, fieldErrors: { images: expect.stringContaining("Imagem 2") } });
    for (const url of ["ftp://x.com", "javascript:alert(1)", "not a url", "https://user:pw@x.com"]) {
      expect(validateSuggestInput(input({ referenceUrl: url }))).toMatchObject({ ok: false, fieldErrors: { referenceUrl: expect.any(String) } });
    }
    expect(validateSuggestInput(input({ referenceUrl: `https://x.com/${"a".repeat(500)}` })).ok).toBe(false);
  });

  it("rejects images whose total payload would not fit the request (Vercel 4.5 MB limit)", () => {
    const heavy = `data:image/jpeg;base64,${Buffer.alloc(1_000_000, 1).toString("base64")}`; // ~1.33 MB each: valid alone, 4 MB together
    expect(validateSuggestInput(input({ images: [heavy, heavy] })).ok).toBe(true);
    expect(validateSuggestInput(input({ images: [heavy, heavy, heavy] }))).toMatchObject({ ok: false, fieldErrors: { images: expect.stringMatching(/somam 4,0 MB e o limite do envio é 3,5 MB/) } });
  });
});

describe("designFieldErrors (API messages -> form fields)", () => {
  it("maps theme paths to the editor's dotted keys with pt-BR text", () => {
    expect(designFieldErrors("theme.hero.headline: at most 80 characters")).toEqual({ "hero.headline": "use no máximo 80 caracteres." });
    expect(designFieldErrors("theme.palette.primary: must look like #1a2b3c")).toEqual({ "palette.primary": "use o formato #rrggbb (ex.: #1a2b3c)." });
    expect(designFieldErrors("theme.benefits.2.title: required")).toEqual({ "benefits.2.title": "campo obrigatório." });
    expect(designFieldErrors("theme.about: no markup or control characters")).toEqual({ about: "não use < > nem caracteres de controle." });
    expect(designFieldErrors("theme.fontPair: Invalid option: expected one of")).toEqual({ fontPair: "valor não permitido." });
    expect(designFieldErrors("theme.(root): Unrecognized key")).toBeUndefined();
  });

  it("maps the suggestion inputs", () => {
    expect(designFieldErrors("images[1] must be at most 1.5 MB")).toEqual({ images: "Imagem 2: no máximo 1,5 MB." });
    expect(designFieldErrors("images[0] is not a valid png file")).toEqual({ images: "Imagem 1: o arquivo não é uma imagem válida." });
    expect(designFieldErrors("images[2] must be a base64 data URL (png, jpeg or webp)")).toEqual({ images: "Imagem 3: use PNG, JPEG ou WebP." });
    expect(designFieldErrors("images must be a list of at most 3 images")).toEqual({ images: "Envie no máximo 3 imagens." });
    expect(designFieldErrors("prompt must have at most 1500 characters")).toEqual({ prompt: "A descrição pode ter no máximo 1500 caracteres." });
    expect(designFieldErrors("count must be an integer between 1 and 3")).toEqual({ count: "Escolha de 1 a 3 sugestões." });
    expect(designFieldErrors("describe the store, send an image or give a reference URL")).toEqual({ _form: "Descreva a loja, envie uma imagem ou informe uma URL de referência." });
    expect(designFieldErrors("referenceUrl must use https")).toEqual({ referenceUrl: "A URL precisa começar com https://." });
    expect(designFieldErrors("referenceUrl must point to a public website")).toEqual({ referenceUrl: "Use o endereço de um site público." });
    expect(designFieldErrors("something unrelated")).toBeUndefined();
  });

  it("is part of the generic API field error mapping (shared with the delivery address)", () => {
    expect(apiFieldErrors("theme.hero.ctaLabel: at most 24 characters")).toEqual({ "hero.ctaLabel": "use no máximo 24 caracteres." });
    expect(apiFieldErrors("shippingAddress.postalCode must have 8 digits (CEP)")).toEqual({ postalCode: "CEP: informe os 8 dígitos." });
  });
});

describe("error mapping for the design endpoints", () => {
  const message = (status: number, code: string, text: string) => friendlyError(new ApiError(status, code, text)).message;

  it("explains that the AI is not configured (422)", () => {
    expect(message(422, "business_rule_violation", "AI design is not configured on this platform")).toBe(
      "A IA de design não está configurada nesta plataforma. Peça ao administrador da plataforma para configurar a chave de IA.",
    );
  });

  it("tells how long to wait when the hourly limit is hit (422)", () => {
    expect(message(422, "business_rule_violation", "design suggestions are limited per hour: try again in 12 minute(s)")).toBe(
      "Você atingiu o limite de sugestões por hora. Tente novamente em 12 minutos.",
    );
    expect(message(422, "business_rule_violation", "design suggestions are limited per hour: try again in 1 minute(s)")).toBe(
      "Você atingiu o limite de sugestões por hora. Tente novamente em 1 minuto.",
    );
  });

  it("shows a friendly retry message for model failures (502), in English or Portuguese", () => {
    const retry = "A IA não conseguiu gerar um design agora. Tente novamente em instantes ou com outra descrição.";
    expect(message(502, "gateway_error", "The language model did not return a usable design")).toBe(retry);
    expect(message(502, "gateway_error", "Could not reach the language model")).toBe(retry);
    expect(message(502, "gateway_error", "The language model rejected the request: quota")).toBe(retry);
    expect(message(502, "gateway_error", "A IA não devolveu um design válido. Tente novamente com outra descrição.")).toBe(retry);
    expect(message(502, "gateway_error", "Too many redirects")).toMatch(/site de referência/);
  });

  it("gives a top-level message for validation errors that also mark fields (400)", () => {
    expect(message(400, "validation_error", "theme.hero.headline: at most 80 characters")).toBe("O design tem campos inválidos. Revise os campos destacados.");
    expect(message(400, "validation_error", "referenceUrl must use https")).toBe("Revise os campos destacados e tente novamente.");
    expect(message(400, "validation_error", "images[0] is not a valid png file")).toBe("Revise os campos destacados e tente novamente.");
  });
});

describe("progressMessage", () => {
  it("moves through the stages of the long wait", () => {
    expect(progressMessage(0)).toMatch(/Enviando/);
    expect(progressMessage(10)).toMatch(/analisando/);
    expect(progressMessage(25)).toMatch(/Criando/);
    expect(progressMessage(55)).toMatch(/Quase lá/);
  });
});
