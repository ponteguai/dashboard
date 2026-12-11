import type { ShippingAddress } from "@/lib/api/types";

export const BR_STATES = [
  ["AC", "Acre"], ["AL", "Alagoas"], ["AP", "Amapá"], ["AM", "Amazonas"], ["BA", "Bahia"], ["CE", "Ceará"],
  ["DF", "Distrito Federal"], ["ES", "Espírito Santo"], ["GO", "Goiás"], ["MA", "Maranhão"], ["MT", "Mato Grosso"],
  ["MS", "Mato Grosso do Sul"], ["MG", "Minas Gerais"], ["PA", "Pará"], ["PB", "Paraíba"], ["PR", "Paraná"],
  ["PE", "Pernambuco"], ["PI", "Piauí"], ["RJ", "Rio de Janeiro"], ["RN", "Rio Grande do Norte"],
  ["RS", "Rio Grande do Sul"], ["RO", "Rondônia"], ["RR", "Roraima"], ["SC", "Santa Catarina"], ["SP", "São Paulo"],
  ["SE", "Sergipe"], ["TO", "Tocantins"],
] as const;

const UF_SET: ReadonlySet<string> = new Set(BR_STATES.map(([uf]) => uf));

export function isValidUf(value: string): boolean {
  return UF_SET.has(value.trim().toUpperCase());
}

/** Digits of a CEP, at most 8 (what the API stores). */
export function cepDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 8);
}

/** Input mask while typing: `01234567` -> `01234-567`. */
export function maskCep(value: string): string {
  const digits = cepDigits(value);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

export function isValidCep(value: string): boolean {
  return /^\d{8}$/.test(value.replace(/\D/g, ""));
}

/** `01234567` -> `01234-567` (unchanged when it is not 8 digits). */
export function formatCep(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length === 8 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : value;
}

/** What the CEP lookup Server Action answers (a typed result, never a thrown error). */
export type CepLookupResult =
  | { status: "found"; address: CepAddress }
  | { status: "not_found" }
  | { status: "invalid" }
  | { status: "unavailable" };

export interface CepAddress {
  street: string | null;
  neighborhood: string | null;
  city: string;
  state: string;
}

export type CepAutofillField = "street" | "neighborhood" | "city" | "state";
export type CepAutofillValues = Record<CepAutofillField, string>;
export type CepLookupStatus = "idle" | "loading" | CepLookupResult["status"];

export const CEP_AUTOFILL_FIELDS: readonly CepAutofillField[] = ["street", "neighborhood", "city", "state"];
const CEP_AUTOFILL_MAX: Record<CepAutofillField, number> = { street: 160, neighborhood: 80, city: 80, state: 2 };

/**
 * The address fields after a CEP lookup: what the person typed (`edited`, not blank) is kept as is; the other fields take
 * the CEP's values (a whole-city CEP has no street/neighborhood: those are cleared, never left over from a previous CEP).
 */
export function cepAutofill(current: CepAutofillValues, edited: ReadonlySet<CepAutofillField>, address: CepAddress): CepAutofillValues {
  const state = address.state.trim().toUpperCase();
  const incoming: CepAutofillValues = {
    street: address.street?.trim() ?? "",
    neighborhood: address.neighborhood?.trim() ?? "",
    city: address.city.trim(),
    state: isValidUf(state) ? state : "",
  };
  const next = { ...current };
  for (const field of CEP_AUTOFILL_FIELDS) if (!edited.has(field) || current[field].trim() === "") next[field] = incoming[field].slice(0, CEP_AUTOFILL_MAX[field]);
  return next;
}

/** Text of the status line under the CEP field (announced with `aria-live`). */
export function cepStatusMessage(status: CepLookupStatus): string {
  switch (status) {
    case "loading":
      return "Buscando CEP…";
    case "found":
      return "Endereço preenchido pelo CEP. Confira os campos.";
    case "not_found":
      return "CEP não encontrado: preencha o endereço.";
    case "unavailable":
      return "Não foi possível buscar o CEP agora: preencha o endereço.";
    default:
      return "";
  }
}

/** "Rua das Flores, 123 - Apto 4" */
export function streetLine(address: Pick<ShippingAddress, "street" | "number" | "complement">): string {
  const base = `${address.street}, ${address.number}`;
  return address.complement ? `${base} - ${address.complement}` : base;
}

/** "São Paulo - SP" */
export function cityLine(address: Pick<ShippingAddress, "city" | "state">): string {
  return `${address.city} - ${address.state}`;
}

/** Text ready for a shipping label (one item per line): recipient, street, neighborhood, city/UF, CEP. */
export function addressLabelText(address: ShippingAddress): string {
  return [address.recipientName, streetLine(address), address.neighborhood, cityLine(address), `CEP ${formatCep(address.postalCode)}`].join("\n");
}

/** Single-line summary for lists. */
export function addressOneLine(address: ShippingAddress): string {
  return `${streetLine(address)}, ${address.neighborhood}, ${cityLine(address)}, ${formatCep(address.postalCode)}`;
}

/** API error text for `shippingAddress.<field>` -> the form field it refers to. */
export const ADDRESS_FIELD_LABELS: Record<keyof ShippingAddress, string> = {
  recipientName: "Nome do destinatário",
  postalCode: "CEP",
  street: "Rua",
  number: "Número",
  complement: "Complemento",
  neighborhood: "Bairro",
  city: "Cidade",
  state: "UF",
};

export function isAddressField(value: string): value is keyof ShippingAddress {
  return value in ADDRESS_FIELD_LABELS;
}
