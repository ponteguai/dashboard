import { describe, expect, it } from "vitest";
import { validateWith } from "@/components/forms/use-client-validation";
import { addressFormSchema } from "@/lib/schemas/address";
import { createCustomerSchema } from "@/lib/schemas/customers";
import { publishProductSchema } from "@/lib/schemas/products";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

describe("validateWith", () => {
  it("returns null when the data satisfies the schema", () => {
    expect(validateWith(createCustomerSchema)(form({ name: "Maria", email: "maria@example.com", kind: "retail" }))).toBeNull();
  });

  it("returns pt-BR messages keyed by field name", () => {
    const failure = validateWith(createCustomerSchema)(form({ name: " ", email: "nope", phone: "12", kind: "retail" }));
    expect(failure?.fieldErrors).toMatchObject({
      name: "Nome: campo obrigatório.",
      email: "E-mail: informe um endereço válido.",
      phone: expect.stringContaining("Telefone"),
    });
  });

  it("merges the errors of several schemas validated against the same form", () => {
    const failure = validateWith(createCustomerSchema, addressFormSchema)(form({ name: "", kind: "retail", delivery: "delivery", postalCode: "123" }));
    expect(Object.keys(failure?.fieldErrors ?? {})).toEqual(expect.arrayContaining(["name", "postalCode", "street", "state"]));
  });

  it("rejects an invalid store position", () => {
    const base = { storeId: crypto.randomUUID(), productId: crypto.randomUUID() };
    expect(validateWith(publishProductSchema)(form({ ...base, position: "abc" }))?.fieldErrors?.position).toContain("Posição");
    expect(validateWith(publishProductSchema)(form({ ...base, position: "3" }))).toBeNull();
  });
});
