// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Store } from "@/lib/api/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/app/(dashboard)/stores/actions", () => ({ updateStoreAction: vi.fn() }));
vi.mock("@/components/stores/logo-field", () => ({ LogoField: () => null }));

import { updateStoreAction } from "@/app/(dashboard)/stores/actions";
import { StoreSettingsForm } from "./store-settings-form";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const store = { id: "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f", name: "Loja", slug: "loja", status: "active", contactPhone: null, externalFrontendUrl: null, allowedOrigins: [] } as unknown as Store;
const uploads = { enabled: false, storageOrigin: null, isDev: false };
const suggestions = [{ phone: "+55 45 99999-0000", label: "Vendas · agente Sofia" }];

describe("WhatsApp buyer notifications", () => {
  const names = ["notifyBuyersWhatsappOnOrder", "notifyBuyersWhatsappOnShipment", "notifyBuyersWhatsappOnRefund", "notifyBuyersWhatsappOnUnpaid"] as const;
  const labels = [
    "Avisar o comprador por WhatsApp quando o pedido for recebido",
    "Avisar o comprador por WhatsApp quando o envio mudar de status",
    "Avisar o comprador por WhatsApp quando houver reembolso",
    "Lembrar o comprador por WhatsApp quando o pedido não for pago",
  ];
  const warning = /nenhuma mensagem será enviada/;

  it("renders the four switches off for a store without the flags", () => {
    render(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} />);
    for (const label of labels) expect((screen.getByRole("switch", { name: new RegExp(label) }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText("Por e-mail")).toBeTruthy();
    expect(screen.getByText("Por WhatsApp")).toBeTruthy();
  });

  it("renders them on when the store has them enabled, each one on its own", () => {
    const enabled = { ...store, notifyBuyersWhatsappOnOrder: true, notifyBuyersWhatsappOnShipment: false, notifyBuyersWhatsappOnRefund: true, notifyBuyersWhatsappOnUnpaid: true } as Store;
    render(<StoreSettingsForm store={enabled} readOnly={false} uploads={uploads} />);
    const state = labels.map((label) => (screen.getByRole("switch", { name: new RegExp(label) }) as HTMLInputElement).checked);
    expect(state).toEqual([true, false, true, true]);
  });

  it("sends the checked switches with the form and omits the unchecked ones", async () => {
    vi.mocked(updateStoreAction).mockResolvedValue({ ok: true });
    render(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} />);
    await userEvent.click(screen.getByRole("switch", { name: new RegExp(labels[2]!) }));
    await userEvent.click(screen.getByRole("switch", { name: new RegExp(labels[3]!) }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar configurações" }));
    await waitFor(() => expect(updateStoreAction).toHaveBeenCalledTimes(1));
    const sent = vi.mocked(updateStoreAction).mock.calls[0]![1] as FormData;
    expect(sent.get(names[2])).toBe("on");
    expect(sent.get(names[3])).toBe("on");
    expect(sent.get(names[0])).toBeNull();
    expect(sent.get(names[1])).toBeNull();
  });

  it("warns about the missing connected channel only when hasConnectedChannel is false", () => {
    const { rerender } = render(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} />);
    expect(screen.queryByText(warning)).toBeNull();
    rerender(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} hasConnectedChannel />);
    expect(screen.queryByText(warning)).toBeNull();
    rerender(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} hasConnectedChannel={false} />);
    expect(screen.getByText(warning)).toBeTruthy();
  });
});

describe("staff alert number", () => {
  const field = () => screen.getByLabelText("Número para avisos da equipe (WhatsApp)") as HTMLInputElement;

  it("is empty for a store without it and shows the saved number otherwise", () => {
    const { rerender } = render(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} />);
    expect(screen.getByText("Avisos à equipe")).toBeTruthy();
    expect(field().value).toBe("");
    rerender(<StoreSettingsForm store={{ ...store, handoffAlertPhone: "+55 45 98888-7777" } as Store} readOnly={false} uploads={uploads} />);
    expect(field().value).toBe("+55 45 98888-7777");
  });

  it("is sent with the form, empty when cleared so the API drops it, and kept apart from the public contact phone", async () => {
    vi.mocked(updateStoreAction).mockResolvedValue({ ok: true });
    render(<StoreSettingsForm store={{ ...store, handoffAlertPhone: "+55 45 98888-7777" } as Store} readOnly={false} uploads={uploads} />);
    await userEvent.clear(field());
    await userEvent.click(screen.getByRole("button", { name: "Salvar configurações" }));
    await waitFor(() => expect(updateStoreAction).toHaveBeenCalledTimes(1));
    const sent = vi.mocked(updateStoreAction).mock.calls[0]![1] as FormData;
    expect(sent.get("handoffAlertPhone")).toBe("");
    expect(sent.get("contactPhone")).toBe("");
  });

  it("is not filled by the channel suggestions of the contact phone", async () => {
    render(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} phoneSuggestions={suggestions} />);
    await userEvent.click(screen.getByRole("button", { name: /Usar o número \+55 45 99999-0000/ }));
    expect(field().value).toBe("");
  });
});

describe("contact phone suggestions", () => {
  it("fills the field with the number of a connected channel and stops offering it once it is there", async () => {
    render(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} phoneSuggestions={suggestions} />);
    const field = screen.getByLabelText(/Telefone/) as HTMLInputElement;

    await userEvent.click(screen.getByRole("button", { name: /Usar o número \+55 45 99999-0000/ }));
    expect(field.value).toBe("+55 45 99999-0000");
    expect(screen.queryByRole("button", { name: /Usar o número/ })).toBeNull();
  });

  it("offers nothing without connected channels or to someone who cannot edit", () => {
    const { rerender } = render(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} />);
    expect(screen.queryByText("Canais conectados:")).toBeNull();
    rerender(<StoreSettingsForm store={store} readOnly uploads={uploads} phoneSuggestions={suggestions} />);
    expect(screen.queryByText("Canais conectados:")).toBeNull();
  });
});
