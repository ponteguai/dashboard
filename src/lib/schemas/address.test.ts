import { describe, expect, it } from "vitest";
import { parseForm } from "@/lib/actions/form";
import { apiFieldErrors, ApiError, friendlyError } from "@/lib/api/errors";
import { addressFormSchema } from "./address";
import { updateOrderSchema } from "./orders";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

const valid = {
  delivery: "delivery",
  recipientName: " Maria da Silva ",
  postalCode: "01310-100",
  street: "Avenida Paulista",
  number: "1578",
  complement: "",
  neighborhood: "Bela Vista",
  city: "São Paulo",
  state: "sp",
};

describe("addressFormSchema", () => {
  it("normalizes a delivery address: CEP digits, UF uppercase, blank complement -> null", () => {
    expect(parseForm(addressFormSchema, form(valid))).toEqual({
      success: true,
      data: {
        delivery: true,
        shippingAddress: {
          recipientName: "Maria da Silva",
          postalCode: "01310100",
          street: "Avenida Paulista",
          number: "1578",
          complement: null,
          neighborhood: "Bela Vista",
          city: "São Paulo",
          state: "SP",
        },
      },
    });
  });

  it("means no address for pickup, or when the section is absent (other fields are ignored)", () => {
    expect(parseForm(addressFormSchema, form({ delivery: "pickup", street: "x" }))).toEqual({ success: true, data: { delivery: false, shippingAddress: null } });
    expect(parseForm(addressFormSchema, form({}))).toEqual({ success: true, data: { delivery: false, shippingAddress: null } });
  });

  it("reports field-level pt-BR errors keyed by field, like the API validates", () => {
    const result = parseForm(addressFormSchema, form({ ...valid, postalCode: "123", state: "XX", street: " ", recipientName: "A" }));
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.failure.fieldErrors).toMatchObject({
      postalCode: "CEP: informe os 8 dígitos.",
      state: "UF: escolha um estado brasileiro.",
      street: "Rua: campo obrigatório.",
      recipientName: "Nome do destinatário: use pelo menos 2 caracteres.",
    });
  });

  it("requires every mandatory field when delivering and enforces the API length limits", () => {
    const empty = parseForm(addressFormSchema, form({ delivery: "delivery" }));
    expect(empty.success).toBe(false);
    if (!empty.success) expect(Object.keys(empty.failure.fieldErrors ?? {}).sort()).toEqual(["city", "neighborhood", "number", "postalCode", "recipientName", "state", "street"]);
    expect(parseForm(addressFormSchema, form({ ...valid, number: "S/N" })).success).toBe(true);
    expect(parseForm(addressFormSchema, form({ ...valid, number: "1".repeat(21) })).success).toBe(false);
    expect(parseForm(addressFormSchema, form({ ...valid, complement: "x".repeat(81) })).success).toBe(false);
    expect(parseForm(addressFormSchema, form({ ...valid, delivery: "courier" })).success).toBe(false);
  });
});

describe("updateOrderSchema", () => {
  const id = "0b0e4a3c-1c3f-4f4e-9a55-0d2f7a9f1111";

  it("clears blank notes with null and limits them to 2000 characters", () => {
    expect(parseForm(updateOrderSchema, form({ orderId: id, notes: "  " }))).toEqual({ success: true, data: { orderId: id, notes: null } });
    expect(parseForm(updateOrderSchema, form({ orderId: id, notes: " Ligar antes " }))).toMatchObject({ data: { notes: "Ligar antes" } });
    expect(parseForm(updateOrderSchema, form({ orderId: id, notes: "x".repeat(2001) })).success).toBe(false);
    expect(parseForm(updateOrderSchema, form({ orderId: "x", notes: "" })).success).toBe(false);
  });
});

describe("API address error mapping", () => {
  it("maps shippingAddress.<field> messages to form fields", () => {
    expect(apiFieldErrors("shippingAddress.postalCode must have 8 digits (CEP)")).toEqual({ postalCode: "CEP: informe os 8 dígitos." });
    expect(apiFieldErrors("shippingAddress.state must be a Brazilian state code (UF)")).toEqual({ state: "UF: escolha um estado brasileiro." });
    expect(apiFieldErrors("shippingAddress.street must have between 1 and 160 characters; shippingAddress.city: Required")).toMatchObject({
      street: expect.stringContaining("Rua"),
      city: expect.stringContaining("Cidade"),
    });
  });

  it("ignores unrelated or unknown fields", () => {
    expect(apiFieldErrors("items[0].quantity must be a positive integer")).toBeUndefined();
    expect(apiFieldErrors("shippingAddress must be an object")).toBeUndefined();
    expect(apiFieldErrors("shippingAddress.hack must be x")).toBeUndefined();
  });

  it("gives a friendly top-level message for address validation errors and closed orders", () => {
    expect(friendlyError(new ApiError(400, "validation_error", "shippingAddress.postalCode must have 8 digits (CEP)")).message).toBe("Endereço de entrega inválido. Revise os campos destacados.");
    expect(friendlyError(new ApiError(422, "business_rule_violation", "order is already cancelled")).message).toBe("O pedido já está cancelado ou concluído.");
  });
});
