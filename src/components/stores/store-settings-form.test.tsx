// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Store } from "@/lib/api/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/app/(dashboard)/stores/actions", () => ({ updateStoreAction: vi.fn() }));
vi.mock("@/components/stores/logo-field", () => ({ LogoField: () => null }));

import { StoreSettingsForm } from "./store-settings-form";

afterEach(cleanup);

const store = { id: "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f", name: "Loja", slug: "loja", status: "active", contactPhone: null, allowedOrigins: [] } as unknown as Store;
const uploads = { enabled: false, storageOrigin: null, isDev: false };
const suggestions = [{ phone: "+55 45 99999-0000", label: "Vendas · agente Sofia" }];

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
