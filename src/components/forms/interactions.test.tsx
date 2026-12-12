// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const STORE_ID = "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/app/(dashboard)/customers/actions", () => ({ createCustomerAction: vi.fn(), updateCustomerAction: vi.fn() }));
vi.mock("@/app/(dashboard)/products/actions", () => ({ createProductAction: vi.fn(), updateProductAction: vi.fn() }));
vi.mock("@/app/(dashboard)/channels/actions", () => ({ createChannelAction: vi.fn(), updateChannelAction: vi.fn(), deleteChannelAction: vi.fn() }));
vi.mock("@/components/whatsapp/pairing-dialog", () => ({ PairingDialog: () => null }));
// The uploader talks to Supabase: stand in with one that is always busy (when it has a store to upload to)
vi.mock("@/components/forms/image-uploader", () => ({
  ImageUploader: ({ storeId, onBusyChange }: { storeId: string | null; onBusyChange?: (busy: boolean) => void }) => {
    React.useEffect(() => onBusyChange?.(storeId !== null), [storeId, onBusyChange]);
    return <div>enviando</div>;
  },
}));

import { createChannelAction } from "@/app/(dashboard)/channels/actions";
import { createCustomerAction } from "@/app/(dashboard)/customers/actions";
import { createProductAction } from "@/app/(dashboard)/products/actions";
import { FilterForm } from "@/components/forms/filter-form";
import { CustomerForm } from "@/components/customers/customer-form";
import { ProductForm } from "@/components/products/product-form";
import { ChannelsManager } from "@/components/whatsapp/channels-manager";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("client validation", () => {
  it("shows the field message and never calls the Server Action with invalid input", async () => {
    render(<CustomerForm />);
    await userEvent.click(screen.getByRole("button", { name: "Criar cliente" }));

    expect(createCustomerAction).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^Nome/)).toHaveProperty("ariaInvalid", "true");
  });

  it("calls the action once the form is valid and keeps the button busy while it runs", async () => {
    vi.mocked(createCustomerAction).mockReturnValue(new Promise(() => undefined));
    render(<CustomerForm />);
    await userEvent.type(screen.getByLabelText(/^Nome/), "Maria Souza");
    await userEvent.click(screen.getByRole("button", { name: "Criar cliente" }));

    await waitFor(() => expect(createCustomerAction).toHaveBeenCalledTimes(1));
    const button = await screen.findByRole("button", { name: "Salvando…" });
    expect(button).toHaveProperty("disabled", true);
  });
});

describe("product form", () => {
  it("holds the submit button while an image is uploading", async () => {
    render(<ProductForm uploadStoreId={STORE_ID} uploads={{ enabled: true, storageOrigin: "https://abc.supabase.co", isDev: false }} />);

    const button = await screen.findByRole("button", { name: "Enviando imagens…" });
    expect(button).toHaveProperty("disabled", true);
    fireEvent.submit(button.closest("form") as HTMLFormElement);
    expect(createProductAction).not.toHaveBeenCalled();
  });

  it("picks existing brands and tags from selects, and opens an input for a new one", async () => {
    const facets = { brands: [{ name: "Dior", productCount: 2 }], tags: [{ name: "masculino", productCount: 3 }, { name: "amadeirado", productCount: 1 }] };
    const { container } = render(<ProductForm facets={facets} uploadStoreId={null} uploads={{ enabled: false, storageOrigin: null, isDev: false }} />);
    const posted = (name: string) => (container.querySelector(`input[type="hidden"][name="${name}"]`) as HTMLInputElement).value;

    const brand = screen.getByLabelText("Marca") as HTMLSelectElement;
    expect([...brand.options].map((option) => option.textContent)).toEqual(["Sem marca", "Dior", "Outra marca…"]);
    expect(screen.queryByLabelText("Nova marca")).toBeNull();
    await userEvent.selectOptions(brand, "Dior");
    expect(posted("brand")).toBe("Dior");
    await userEvent.selectOptions(brand, "Outra marca…");
    await userEvent.type(screen.getByLabelText("Nova marca"), "  chanel  ");
    expect(posted("brand")).toBe("chanel");
    await userEvent.clear(screen.getByLabelText("Nova marca"));
    await userEvent.type(screen.getByLabelText("Nova marca"), "dior");
    expect(posted("brand"), "a new brand spelled like an existing one takes its spelling").toBe("Dior");

    const tags = screen.getByLabelText("Tags") as HTMLSelectElement;
    expect([...tags.options].map((option) => option.textContent)).toEqual(["Adicionar uma tag…", "masculino", "amadeirado", "Outra tag…"]);
    await userEvent.selectOptions(tags, "masculino");
    expect(posted("tags")).toBe("masculino");
    expect([...tags.options].map((option) => option.textContent)).not.toContain("masculino");

    await userEvent.selectOptions(tags, "Outra tag…");
    await userEvent.type(screen.getByLabelText("Nova tag"), "Verão, praia{Enter}");
    expect(posted("tags")).toBe("masculino, verão, praia");
    expect(createProductAction).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Remover a tag verão" }));
    expect(posted("tags")).toBe("masculino, praia");
  });

  it("goes straight to the inputs when the catalog has no brands or tags yet", async () => {
    const { container } = render(<ProductForm uploadStoreId={null} uploads={{ enabled: false, storageOrigin: null, isDev: false }} />);
    await userEvent.type(screen.getByLabelText("Marca"), "Dior");
    await userEvent.type(screen.getByLabelText("Tags"), "novo");
    expect((container.querySelector('input[type="hidden"][name="brand"]') as HTMLInputElement).value).toBe("Dior");
    expect((container.querySelector('input[type="hidden"][name="tags"]') as HTMLInputElement).value, "text not added yet still posts").toBe("novo");
  });

  it("rejects too many tags before calling the action", async () => {
    render(<ProductForm uploadStoreId={null} uploads={{ enabled: false, storageOrigin: null, isDev: false }} />);
    await userEvent.type(screen.getByLabelText(/^SKU/), "P-1");
    await userEvent.type(screen.getByLabelText(/^Nome/), "Perfume");
    fireEvent.change(screen.getByLabelText("Tags"), { target: { value: Array.from({ length: 21 }, (_, i) => `t${i}`).join(", ") } });
    await userEvent.click(screen.getByRole("button", { name: "Criar produto" }));

    expect(await screen.findByText("Tags: no máximo 20 por produto.")).toBeTruthy();
    expect(createProductAction).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Tags")).toHaveProperty("ariaInvalid", "true");
  });
});

describe("create channel dialog", () => {
  it("cannot be closed with Escape while the channel is being created", async () => {
    vi.mocked(createChannelAction).mockReturnValue(new Promise(() => undefined));
    render(<ChannelsManager channels={[]} stores={[{ id: STORE_ID, name: "Loja Centro" }]} agents={[]} canManage />);

    await userEvent.click(screen.getAllByRole("button", { name: /Novo canal/ })[0]!);
    await userEvent.type(await screen.findByLabelText(/Nome do canal/), "Atendimento");
    await userEvent.click(screen.getByRole("button", { name: "Criar canal" }));
    await screen.findByRole("button", { name: "Criando…" });

    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("closes with Escape when nothing is running", async () => {
    render(<ChannelsManager channels={[]} stores={[{ id: STORE_ID, name: "Loja Centro" }]} agents={[]} canManage />);

    await userEvent.click(screen.getAllByRole("button", { name: /Novo canal/ })[0]!);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("FilterForm", () => {
  const rules = [
    { kind: "uuid", field: "tenantId", label: "Empresa" },
    { kind: "dateRange", from: "from", to: "to" },
  ] as const;

  function setup() {
    render(
      <FilterForm rules={rules} action="/admin/audit" aria-label="Filtros">
        <input name="tenantId" aria-label="Empresa" />
        <input name="from" type="date" aria-label="De" />
        <input name="to" type="date" aria-label="Até" />
        <button type="submit">Filtrar</button>
      </FilterForm>,
    );
    return screen.getByRole("form", { name: "Filtros" });
  }

  it("blocks the navigation and explains what is wrong", async () => {
    const form = setup();
    await userEvent.type(screen.getByLabelText("Empresa"), "123");
    const proceeded = fireEvent.submit(form);

    expect(proceeded).toBe(false);
    expect((await screen.findByRole("alert")).textContent).toContain("formato UUID");
    expect(screen.getByLabelText("Empresa").getAttribute("aria-invalid")).toBe("true");
  });

  it("rejects a start date after the end date and clears the message when the field is edited", async () => {
    const form = setup();
    fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-12-10" } });
    fireEvent.change(screen.getByLabelText("Até"), { target: { value: "2026-12-01" } });
    expect(fireEvent.submit(form)).toBe(false);
    expect((await screen.findByRole("alert")).textContent).toContain("data inicial");

    fireEvent.input(screen.getByLabelText("De"), { target: { value: "2026-11-30" } });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("lets a valid form go through", () => {
    const form = setup();
    fireEvent.change(screen.getByLabelText("Empresa"), { target: { value: STORE_ID } });
    expect(fireEvent.submit(form)).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
