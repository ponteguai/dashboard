// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Store } from "@/lib/api/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/app/(dashboard)/stores/actions", () => ({ updateExternalFrontendAction: vi.fn() }));

import { updateExternalFrontendAction } from "@/app/(dashboard)/stores/actions";
import { ExternalFrontendForm } from "./external-frontend-form";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const store = { id: "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f", name: "Loja", slug: "loja-teste", status: "active", externalFrontendUrl: null, allowedOrigins: [] } as unknown as Store;
const SAVE = "Salvar front externo";

describe("custom domains and an external frontend", () => {
  async function setAddressAndSave(domains: string[]) {
    render(<ExternalFrontendForm store={store} readOnly={false} domains={domains} />);
    await userEvent.type(screen.getByLabelText(/Endereço da loja \(front externo\)/), "https://minha-loja.vercel.app");
    await userEvent.click(screen.getByRole("button", { name: SAVE }));
  }

  it("asks before removing the domains, and saves with the removal flag only after confirming", async () => {
    vi.mocked(updateExternalFrontendAction).mockResolvedValue({ ok: true });
    await setAddressAndSave(["loja.cliente.com.br"]);

    expect(await screen.findByText("Remover os domínios personalizados?")).toBeTruthy();
    expect(screen.getByText("loja.cliente.com.br")).toBeTruthy();
    expect(updateExternalFrontendAction).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Remover domínios e salvar" }));
    await waitFor(() => expect(updateExternalFrontendAction).toHaveBeenCalledTimes(1));
    const sent = vi.mocked(updateExternalFrontendAction).mock.calls[0]![1] as FormData;
    expect(sent.get("removeDomains")).toBe("1");
    expect(sent.get("externalFrontendUrl")).toBe("https://minha-loja.vercel.app");
  });

  it("does nothing when the dialog is cancelled, and does not ask when the store has no domains", async () => {
    vi.mocked(updateExternalFrontendAction).mockResolvedValue({ ok: true });
    await setAddressAndSave(["loja.cliente.com.br"]);
    await userEvent.click(await screen.findByRole("button", { name: "Voltar" }));
    expect(updateExternalFrontendAction).not.toHaveBeenCalled();
    cleanup();

    await setAddressAndSave([]);
    await waitFor(() => expect(updateExternalFrontendAction).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Remover os domínios personalizados?")).toBeNull();
    expect((vi.mocked(updateExternalFrontendAction).mock.calls[0]![1] as FormData).get("removeDomains")).toBe("");
  });

  it("takes the \"also allowed\" origins only once there is a main address, and sends them as a list", async () => {
    vi.mocked(updateExternalFrontendAction).mockResolvedValue({ ok: true });
    render(<ExternalFrontendForm store={store} readOnly={false} />);
    expect(screen.getByRole("button", { name: "Adicionar origem" }).matches(":disabled")).toBe(true);

    await userEvent.type(screen.getByLabelText(/Endereço da loja \(front externo\)/), "https://minha-loja.vercel.app");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar origem" }));
    await userEvent.type(screen.getByLabelText("Origem também permitida 1"), "https://teste.minha-loja.vercel.app");
    await userEvent.click(screen.getByRole("button", { name: SAVE }));

    await waitFor(() => expect(updateExternalFrontendAction).toHaveBeenCalledTimes(1));
    const sent = vi.mocked(updateExternalFrontendAction).mock.calls[0]![1] as FormData;
    expect(JSON.parse(String(sent.get("allowedOrigins")))).toEqual(["https://teste.minha-loja.vercel.app"]);
  });

  it("shows no save button to someone who cannot edit", () => {
    render(<ExternalFrontendForm store={store} readOnly />);
    expect(screen.queryByRole("button", { name: SAVE })).toBeNull();
  });
});
