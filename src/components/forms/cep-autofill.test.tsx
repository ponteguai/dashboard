// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/app/(dashboard)/orders/postal-code-actions", () => ({ lookupPostalCodeAction: vi.fn() }));

import { lookupPostalCodeAction } from "@/app/(dashboard)/orders/postal-code-actions";
import { AddressSection } from "@/components/orders/address-section";
import type { CepLookupResult } from "@/lib/domain/address";

const lookup = vi.mocked(lookupPostalCodeAction);
const PAULISTA: CepLookupResult = { status: "found", address: { street: "Avenida Paulista", neighborhood: "Bela Vista", city: "São Paulo", state: "SP" } };
const FOZ: CepLookupResult = { status: "found", address: { street: null, neighborhood: null, city: "Foz do Iguaçu", state: "PR" } };

const field = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;
const values = () => ({ street: field(/^Rua/).value, neighborhood: field(/^Bairro/).value, city: field(/^Cidade/).value, state: field(/^UF/).value });

async function renderDelivery() {
  render(<AddressSection idPrefix="t" fieldError={() => undefined} />);
  await userEvent.click(screen.getByLabelText(/Entrega no endereço/));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("CEP autocomplete", () => {
  it("looks up once the CEP is complete, fills the address, announces it and focuses the number", async () => {
    lookup.mockResolvedValue(PAULISTA);
    await renderDelivery();
    await userEvent.type(field(/^CEP/), "01310100");

    expect(field(/^CEP/).value).toBe("01310-100");
    expect(screen.getByRole("status").textContent).toBe("Buscando CEP…");
    await waitFor(() => expect(values()).toEqual({ street: "Avenida Paulista", neighborhood: "Bela Vista", city: "São Paulo", state: "SP" }));
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith("01310100");
    expect(document.activeElement).toBe(field(/^Número/));
  });

  it("on a new CEP replaces autofilled values, clears what the new CEP lacks and keeps what the person typed", async () => {
    lookup.mockResolvedValueOnce(PAULISTA).mockResolvedValueOnce(FOZ);
    await renderDelivery();
    await userEvent.type(field(/^CEP/), "01310100");
    await waitFor(() => expect(field(/^Bairro/).value).toBe("Bela Vista"));
    await userEvent.clear(field(/^Rua/));
    await userEvent.type(field(/^Rua/), "Rua que eu digitei");

    await userEvent.clear(field(/^CEP/));
    await userEvent.type(field(/^CEP/), "85851000");
    await waitFor(() => expect(values()).toEqual({ street: "Rua que eu digitei", neighborhood: "", city: "Foz do Iguaçu", state: "PR" }));
  });

  it("asks for manual input when the CEP is unknown and never blocks when the service is down", async () => {
    lookup.mockResolvedValueOnce({ status: "not_found" }).mockRejectedValueOnce(new Error("offline"));
    await renderDelivery();
    await userEvent.type(field(/^CEP/), "00000000");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("CEP não encontrado: preencha o endereço."));

    await userEvent.clear(field(/^CEP/));
    await userEvent.type(field(/^CEP/), "11111111");
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/Não foi possível buscar o CEP/));
    await userEvent.type(field(/^Cidade/), "Manual");
    expect(field(/^Cidade/).value).toBe("Manual");
  });

  it("ignores the answer for a CEP that is no longer in the field", async () => {
    let answerFirst: (result: CepLookupResult) => void = () => undefined;
    lookup.mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve))).mockResolvedValueOnce(FOZ);
    await renderDelivery();
    await userEvent.type(field(/^CEP/), "01310100");
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));

    await userEvent.clear(field(/^CEP/));
    await userEvent.type(field(/^CEP/), "85851000");
    await waitFor(() => expect(field(/^Cidade/).value).toBe("Foz do Iguaçu"));
    await act(async () => answerFirst(PAULISTA));
    expect(values()).toEqual({ street: "", neighborhood: "", city: "Foz do Iguaçu", state: "PR" });
  });

  it("does not look up an existing address on open, only when the CEP is edited", async () => {
    render(
      <AddressSection
        idPrefix="e"
        fieldError={() => undefined}
        defaultAddress={{ recipientName: "Maria", postalCode: "01310100", street: "Avenida Paulista", number: "", complement: null, neighborhood: "Bela Vista", city: "São Paulo", state: "SP" }}
      />,
    );
    expect(field(/^CEP/).value).toBe("01310-100");
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(lookup).not.toHaveBeenCalled();
  });
});
