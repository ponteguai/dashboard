// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const CUSTOMER_ID = "44444444-4444-4444-8444-444444444444";
const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/app/(dashboard)/customers/actions", () => ({ eraseCustomerAction: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));

import { eraseCustomerAction } from "@/app/(dashboard)/customers/actions";
import { CustomerPrivacy } from "./customer-privacy";

const erase = vi.mocked(eraseCustomerAction);
const render_ = (props: Partial<Parameters<typeof CustomerPrivacy>[0]> = {}) => render(<CustomerPrivacy customerId={CUSTOMER_ID} customerName="Maria Souza" {...props} />);

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  URL.createObjectURL = vi.fn(() => "blob:dados");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("CustomerPrivacy: exportar dados", () => {
  it("downloads the file from the same-origin route as dados-cliente-<id8>.json", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{"customer":{}}', { status: 200 }));
    const clicked: Array<{ href: string; download: string }> = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.href, download: this.download });
    });
    render_();

    await userEvent.click(screen.getByRole("button", { name: "Exportar dados" }));
    await waitFor(() => expect(clicked).toHaveLength(1));
    expect(fetch).toHaveBeenCalledWith(`/customers/${CUSTOMER_ID}/export`, { cache: "no-store" });
    expect(clicked[0]).toEqual({ href: "blob:dados", download: "dados-cliente-44444444.json" });
    expect(toasts.success).toHaveBeenCalledWith(expect.stringMatching(/download/));
    click.mockRestore();
  });

  it("shows the friendly message the route answered when the export is refused", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ error: "Os dados pessoais deste cliente já foram removidos: não há o que exportar." }), { status: 422, headers: { "content-type": "application/json" } }),
    );
    render_();
    await userEvent.click(screen.getByRole("button", { name: "Exportar dados" }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith("Os dados pessoais deste cliente já foram removidos: não há o que exportar."));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("falls back to a generic message for a failure without a JSON body, and for a network error", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("<html>bad gateway</html>", { status: 502 }));
    render_();
    await userEvent.click(screen.getByRole("button", { name: "Exportar dados" }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith("Não foi possível exportar. Tente novamente."));
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await userEvent.click(screen.getByRole("button", { name: "Exportar dados" }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(expect.stringMatching(/conexão/)));
  });
});

describe("CustomerPrivacy: excluir dados pessoais", () => {
  it("explains what stays, what goes and that it cannot be undone", () => {
    render_();
    expect(screen.getByText("Privacidade (LGPD)")).toBeTruthy();
    expect(screen.getByText(/pedidos e os pagamentos ficam, anonimizados, por obrigação fiscal/i)).toBeTruthy();
    expect(screen.getByText(/Não dá para desfazer/)).toBeTruthy();
    expect(screen.getByText(/Pagar\.me e o próprio WhatsApp, não são afetados/)).toBeTruthy();
  });

  it("asks for the exact name before calling the action", async () => {
    erase.mockReturnValue(new Promise(() => undefined));
    render_();
    await userEvent.click(screen.getByRole("button", { name: "Excluir dados pessoais" }));

    const confirm = screen.getByRole("button", { name: "Excluir definitivamente" });
    const input = screen.getByLabelText(/Digite o nome do cliente/);
    await userEvent.type(input, "maria souza");
    expect(confirm).toHaveProperty("disabled", true);

    await userEvent.clear(input);
    await userEvent.type(input, "Maria Souza");
    expect(confirm).toHaveProperty("disabled", false);
    await userEvent.click(confirm);
    await waitFor(() => expect(erase).toHaveBeenCalledTimes(1));
    const sent = erase.mock.calls[0]![1] as FormData;
    expect([sent.get("customerId"), sent.get("confirmName")]).toEqual([CUSTOMER_ID, "Maria Souza"]);
  });

  it("toasts, closes and refreshes the page after the data was erased", async () => {
    erase.mockResolvedValue({ ok: true, message: "Os dados pessoais do cliente foram removidos." });
    render_();
    await userEvent.click(screen.getByRole("button", { name: "Excluir dados pessoais" }));
    await userEvent.type(screen.getByLabelText(/Digite o nome do cliente/), "Maria Souza");
    await userEvent.click(screen.getByRole("button", { name: "Excluir definitivamente" }));

    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith("Os dados pessoais do cliente foram removidos."));
    expect(router.refresh).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Excluir definitivamente" })).toBeNull());
  });

  it("keeps the dialog open and shows the API's refusal (orders in progress)", async () => {
    erase.mockResolvedValue({ ok: false, code: "business_rule_violation", error: "Este cliente tem 1 pedido em andamento. Conclua ou cancele esse pedido antes de remover os dados." });
    render_();
    await userEvent.click(screen.getByRole("button", { name: "Excluir dados pessoais" }));
    await userEvent.type(screen.getByLabelText(/Digite o nome do cliente/), "Maria Souza");
    await userEvent.click(screen.getByRole("button", { name: "Excluir definitivamente" }));

    expect((await screen.findAllByText(/1 pedido em andamento/)).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Excluir definitivamente" })).toBeTruthy();
    expect(router.refresh).not.toHaveBeenCalled();
    expect(toasts.success).not.toHaveBeenCalled();
  });

  it("shows an unexpected failure of the action in the dialog", async () => {
    erase.mockRejectedValue(new Error("boom"));
    render_();
    await userEvent.click(screen.getByRole("button", { name: "Excluir dados pessoais" }));
    await userEvent.type(screen.getByLabelText(/Digite o nome do cliente/), "Maria Souza");
    await userEvent.click(screen.getByRole("button", { name: "Excluir definitivamente" }));
    expect(await screen.findByText(/erro inesperado/)).toBeTruthy();
  });

  it("disables the erase button and says why when orders are known to be in progress", () => {
    render_({ openOrders: 2 });
    expect(screen.getByText("Há pedidos em andamento")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Excluir dados pessoais" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Exportar dados" })).toHaveProperty("disabled", false);
  });
});
