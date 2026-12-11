import { describe, expect, it } from "vitest";
import { parseForm } from "@/lib/actions/form";
import { createAgentSchema, createChannelSchema, staffMessageSchema } from "./assistant";
import { createTenantSchema } from "./tenant";
import { inviteSchema } from "./team";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

const U1 = "0b0e4a3c-1c3f-4f4e-9a55-0d2f7a9f1111";

// The same schemas validate these forms in the browser (useValidatedForm) before the Server Action runs
describe("forms validated in the browser", () => {
  it("onboarding needs a company name of 2 to 120 characters", () => {
    const blank = parseForm(createTenantSchema, form({ name: "  " }));
    expect(!blank.success && blank.failure.fieldErrors?.name).toBeTruthy();
    expect(parseForm(createTenantSchema, form({ name: "A" })).success).toBe(false);
    expect(parseForm(createTenantSchema, form({ name: "x".repeat(121) })).success).toBe(false);
    expect(parseForm(createTenantSchema, form({ name: " Importados Silva " }))).toEqual({ success: true, data: { name: "Importados Silva" } });
  });

  it("invitation needs a valid e-mail and a role", () => {
    const bad = parseForm(inviteSchema, form({ email: "sem-arroba", role: "operator" }));
    expect(!bad.success && bad.failure.fieldErrors?.email).toBe("E-mail: informe um endereço válido.");
    expect(parseForm(inviteSchema, form({ email: "", role: "operator" })).success).toBe(false);
    expect(parseForm(inviteSchema, form({ email: "Pessoa@Empresa.com.br", role: "operator" }))).toEqual({ success: true, data: { email: "pessoa@empresa.com.br", role: "operator" } });
  });

  it("reply rejects a blank message", () => {
    const blank = parseForm(staffMessageSchema, form({ conversationId: U1, text: "   " }));
    expect(!blank.success && blank.failure.fieldErrors?.text).toBe("Mensagem: campo obrigatório.");
  });

  it("agent needs a name, a temperature between 0 and 1 and a bounded prompt", () => {
    const base = { name: "Vendas", systemPrompt: "", temperature: "0.3", enabledTools: "[]" };
    expect(parseForm(createAgentSchema, form(base)).success).toBe(true);
    const bad = parseForm(createAgentSchema, form({ ...base, name: "", temperature: "2" }));
    expect(!bad.success && Object.keys(bad.failure.fieldErrors ?? {})).toEqual(expect.arrayContaining(["name", "temperature"]));
  });

  it("cloud channel asks for the access token and the phone number id", () => {
    const base = { storeId: U1, name: "Loja Centro", integration: "cloud" };
    const bad = parseForm(createChannelSchema, form(base));
    expect(!bad.success && Object.keys(bad.failure.fieldErrors ?? {})).toEqual(expect.arrayContaining(["accessToken", "phoneNumberId"]));
    expect(parseForm(createChannelSchema, form({ ...base, integration: "baileys" })).success).toBe(true);
  });
});
