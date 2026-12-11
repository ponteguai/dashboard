import { describe, expect, it } from "vitest";
import type { ShippingAddress } from "@/lib/api/types";
import {
  addressLabelText,
  addressOneLine,
  cepAutofill,
  cepDigits,
  cepStatusMessage,
  cityLine,
  formatCep,
  isValidCep,
  isValidUf,
  maskCep,
  streetLine,
  type CepAutofillField,
} from "./address";

const address: ShippingAddress = {
  recipientName: "Maria da Silva",
  postalCode: "01310100",
  street: "Avenida Paulista",
  number: "1578",
  complement: "Apto 42",
  neighborhood: "Bela Vista",
  city: "São Paulo",
  state: "SP",
};

describe("CEP helpers", () => {
  it("masks while typing and never exceeds 8 digits", () => {
    expect(maskCep("0")).toBe("0");
    expect(maskCep("01310")).toBe("01310");
    expect(maskCep("013101")).toBe("01310-1");
    expect(maskCep("01310-100")).toBe("01310-100");
    expect(maskCep("01310100999")).toBe("01310-100");
    expect(maskCep("ab01.310x100")).toBe("01310-100");
  });

  it("extracts digits and formats complete CEPs only", () => {
    expect(cepDigits("01310-100")).toBe("01310100");
    expect(formatCep("01310100")).toBe("01310-100");
    expect(formatCep("0131")).toBe("0131");
  });

  it("validates 8 digits, hyphen allowed", () => {
    expect(isValidCep("01310-100")).toBe(true);
    expect(isValidCep("01310100")).toBe(true);
    expect(isValidCep("0131010")).toBe(false);
    expect(isValidCep("")).toBe(false);
  });
});

describe("UF", () => {
  it("accepts the 27 Brazilian states, case-insensitively", () => {
    expect(isValidUf("SP")).toBe(true);
    expect(isValidUf(" df ")).toBe(true);
    expect(isValidUf("XX")).toBe(false);
    expect(isValidUf("São Paulo")).toBe(false);
  });
});

describe("address text", () => {
  it("builds the street and city lines", () => {
    expect(streetLine(address)).toBe("Avenida Paulista, 1578 - Apto 42");
    expect(streetLine({ ...address, complement: null })).toBe("Avenida Paulista, 1578");
    expect(cityLine(address)).toBe("São Paulo - SP");
  });

  it("formats a shipping label, one item per line", () => {
    expect(addressLabelText(address)).toBe(["Maria da Silva", "Avenida Paulista, 1578 - Apto 42", "Bela Vista", "São Paulo - SP", "CEP 01310-100"].join("\n"));
  });

  it("summarizes on one line", () => {
    expect(addressOneLine({ ...address, complement: null })).toBe("Avenida Paulista, 1578, Bela Vista, São Paulo - SP, 01310-100");
  });
});

describe("cepAutofill", () => {
  const paulista = { street: "Avenida Paulista", neighborhood: "Bela Vista", city: "São Paulo", state: "SP" };
  const none = new Set<CepAutofillField>();

  it("fills every untouched field from the CEP", () => {
    expect(cepAutofill({ street: "", neighborhood: "", city: "", state: "" }, none, paulista)).toEqual(paulista);
  });

  it("replaces values left by a previous CEP and clears the ones a city-wide CEP does not have", () => {
    const next = cepAutofill(paulista, none, { street: null, neighborhood: null, city: "Foz do Iguaçu", state: "pr" });
    expect(next).toEqual({ street: "", neighborhood: "", city: "Foz do Iguaçu", state: "PR" });
  });

  it("never touches what the person typed, but fills a typed field they blanked", () => {
    const typed = new Set<CepAutofillField>(["neighborhood", "city"]);
    const next = cepAutofill({ street: "Rua Velha", neighborhood: "Meu Bairro", city: "", state: "SP" }, typed, { street: null, neighborhood: null, city: "Curitiba", state: "PR" });
    expect(next).toEqual({ street: "", neighborhood: "Meu Bairro", city: "Curitiba", state: "PR" });
  });

  it("clears an untouched UF when the API answers one that is not Brazilian and caps lengths", () => {
    const next = cepAutofill(paulista, none, { street: "R".repeat(200), neighborhood: " Centro ", city: "Cidade", state: "XX" });
    expect(next).toEqual({ street: "R".repeat(160), neighborhood: "Centro", city: "Cidade", state: "" });
  });

  it("has a pt-BR status line for each lookup state", () => {
    expect(cepStatusMessage("loading")).toBe("Buscando CEP…");
    expect(cepStatusMessage("not_found")).toBe("CEP não encontrado: preencha o endereço.");
    expect(cepStatusMessage("unavailable")).toMatch(/preencha o endereço/);
    expect(cepStatusMessage("found")).toMatch(/preenchido/);
    expect(cepStatusMessage("idle")).toBe("");
    expect(cepStatusMessage("invalid")).toBe("");
  });
});
