import { describe, expect, it } from "vitest";
import { validateWith } from "@/components/forms/use-client-validation";
import { addDomainSchema, createStoreSchema, externalFrontendSchema, paymentCredentialsSchema, updateStoreSchema } from "@/lib/schemas/stores";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("client-side validation of the store forms (same schemas as the Server Actions)", () => {
  it("rejects a store without name or with an invalid slug, before any request", () => {
    const failure = validateWith(createStoreSchema)(form({ name: "", slug: "Minha Loja!" }));
    expect(failure?.fieldErrors?.name).toBeTruthy();
    expect(failure?.fieldErrors?.slug).toMatch(/^Endereço \(slug\)/);
    expect(validateWith(createStoreSchema)(form({ name: "Minha Loja", slug: "minha-loja" }))).toBeNull();
  });

  it("flags an invalid hostname and accepts a pasted URL once normalized", () => {
    expect(validateWith(addDomainSchema)(form({ hostname: "nao é domínio" }))?.fieldErrors?.hostname).toMatch(/^Domínio/);
    expect(validateWith(addDomainSchema)(form({ hostname: "" }))?.fieldErrors?.hostname).toBeTruthy();
    expect(validateWith(addDomainSchema)(form({ hostname: "https://Loja.Exemplo.com.br/" }))).toBeNull();
  });

  it("requires the secret key (16-200 chars, no spaces) and checks the optional public key", () => {
    const validate = validateWith(paymentCredentialsSchema);
    expect(validate(form({ secretKey: "" }))?.fieldErrors?.secretKey).toBeTruthy();
    expect(validate(form({ secretKey: "curta" }))?.fieldErrors?.secretKey).toMatch(/16 a 200/);
    expect(validate(form({ secretKey: "sk_test_0123456789abcdef", publicKey: "x" }))?.fieldErrors?.publicKey).toMatch(/^Chave pública/);
    expect(validate(form({ secretKey: "sk_test_0123456789abcdef" }))).toBeNull();
  });

  it("checks color, e-mail and logo URL of the settings form", () => {
    const base = { name: "Loja", slug: "loja", status: "active" };
    const validate = validateWith(updateStoreSchema);
    const failure = validate(form({ ...base, primaryColor: "vermelho", contactEmail: "sem-arroba", logoUrl: "http://x.com/a.png" }));
    expect(Object.keys(failure?.fieldErrors ?? {}).sort()).toEqual(["contactEmail", "logoUrl", "primaryColor"]);
    expect(validate(form({ ...base, primaryColor: "#0F766E" }))).toBeNull();
  });

  it("checks the main address and the extra origins of the external frontend form", () => {
    const validate = validateWith(externalFrontendSchema);
    const failure = validate(form({ externalFrontendUrl: "https://ok.com/caminho", allowedOrigins: JSON.stringify(["https://ok.com", "https://ok.com/caminho"]) }));
    expect(Object.keys(failure?.fieldErrors ?? {}).sort()).toEqual(["allowedOrigins", "externalFrontendUrl"]);
    expect(validate(form({ externalFrontendUrl: "https://loja.vercel.app", allowedOrigins: JSON.stringify(["https://teste.vercel.app"]) }))).toBeNull();
    expect(validate(form({ externalFrontendUrl: "", allowedOrigins: JSON.stringify(["https://teste.vercel.app"]) }))?.fieldErrors?.allowedOrigins).toMatch(/endereço da loja/);
  });
});
