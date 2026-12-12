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

describe("custom domains and an external frontend", () => {
  const withDomain = { ...store, slug: "loja-teste" } as Store;

  async function setAddressAndSave(domains: string[]) {
    render(<StoreSettingsForm store={withDomain} readOnly={false} uploads={uploads} domains={domains} />);
    await userEvent.type(screen.getByLabelText(/Endereço da loja \(front externo\)/), "https://minha-loja.vercel.app");
    await userEvent.click(screen.getByRole("button", { name: "Salvar configurações" }));
  }

  it("asks before removing the domains, and saves with the removal flag only after confirming", async () => {
    vi.mocked(updateStoreAction).mockResolvedValue({ ok: true });
    await setAddressAndSave(["loja.cliente.com.br"]);

    expect(await screen.findByText("Remover os domínios personalizados?")).toBeTruthy();
    expect(screen.getByText("loja.cliente.com.br")).toBeTruthy();
    expect(updateStoreAction).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Remover domínios e salvar" }));
    await waitFor(() => expect(updateStoreAction).toHaveBeenCalledTimes(1));
    const sent = vi.mocked(updateStoreAction).mock.calls[0]![1] as FormData;
    expect(sent.get("removeDomains")).toBe("1");
    expect(sent.get("externalFrontendUrl")).toBe("https://minha-loja.vercel.app");
  });

  it("does nothing when the dialog is cancelled, and does not ask when the store has no domains", async () => {
    vi.mocked(updateStoreAction).mockResolvedValue({ ok: true });
    await setAddressAndSave(["loja.cliente.com.br"]);
    await userEvent.click(await screen.findByRole("button", { name: "Voltar" }));
    expect(updateStoreAction).not.toHaveBeenCalled();
    cleanup();

    await setAddressAndSave([]);
    await waitFor(() => expect(updateStoreAction).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Remover os domínios personalizados?")).toBeNull();
    expect((vi.mocked(updateStoreAction).mock.calls[0]![1] as FormData).get("removeDomains")).toBe("");
  });

  it("takes the \"also allowed\" origins only once there is a main address, and sends them as a list", async () => {
    vi.mocked(updateStoreAction).mockResolvedValue({ ok: true });
    render(<StoreSettingsForm store={withDomain} readOnly={false} uploads={uploads} />);
    expect(screen.getByRole("button", { name: "Adicionar origem" }).matches(":disabled")).toBe(true);

    await userEvent.type(screen.getByLabelText(/Endereço da loja \(front externo\)/), "https://minha-loja.vercel.app");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar origem" }));
    await userEvent.type(screen.getByLabelText("Origem também permitida 1"), "https://teste.minha-loja.vercel.app");
    await userEvent.click(screen.getByRole("button", { name: "Salvar configurações" }));

    await waitFor(() => expect(updateStoreAction).toHaveBeenCalledTimes(1));
    const sent = vi.mocked(updateStoreAction).mock.calls[0]![1] as FormData;
    expect(JSON.parse(String(sent.get("allowedOrigins")))).toEqual(["https://teste.minha-loja.vercel.app"]);
  });
});

describe("WhatsApp buyer notifications", () => {
  const names = ["notifyBuyersWhatsappOnOrder", "notifyBuyersWhatsappOnShipment", "notifyBuyersWhatsappOnRefund"] as const;
  const labels = [
    "Avisar o comprador por WhatsApp quando o pedido for recebido",
    "Avisar o comprador por WhatsApp quando o envio mudar de status",
    "Avisar o comprador por WhatsApp quando houver reembolso",
  ];
  const warning = /nenhuma mensagem será enviada/;

  it("renders the three switches off for a store without the flags", () => {
    render(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} />);
    for (const label of labels) expect((screen.getByRole("switch", { name: new RegExp(label) }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText("Por e-mail")).toBeTruthy();
    expect(screen.getByText("Por WhatsApp")).toBeTruthy();
  });

  it("renders them on when the store has them enabled, each one on its own", () => {
    const enabled = { ...store, notifyBuyersWhatsappOnOrder: true, notifyBuyersWhatsappOnShipment: false, notifyBuyersWhatsappOnRefund: true } as Store;
    render(<StoreSettingsForm store={enabled} readOnly={false} uploads={uploads} />);
    const state = labels.map((label) => (screen.getByRole("switch", { name: new RegExp(label) }) as HTMLInputElement).checked);
    expect(state).toEqual([true, false, true]);
  });

  it("sends the checked switches with the form and omits the unchecked ones", async () => {
    vi.mocked(updateStoreAction).mockResolvedValue({ ok: true });
    render(<StoreSettingsForm store={store} readOnly={false} uploads={uploads} />);
    await userEvent.click(screen.getByRole("switch", { name: new RegExp(labels[2]!) }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar configurações" }));
    await waitFor(() => expect(updateStoreAction).toHaveBeenCalledTimes(1));
    const sent = vi.mocked(updateStoreAction).mock.calls[0]![1] as FormData;
    expect(sent.get(names[2])).toBe("on");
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
