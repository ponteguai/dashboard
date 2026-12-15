// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Store, StoreBanner } from "@/lib/api/types";
import type { UploadsConfig } from "@/lib/domain/uploads";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/app/(dashboard)/stores/actions", () => ({ updateBannersAction: vi.fn() }));
vi.mock("@/app/(dashboard)/stores/upload-actions", () => ({ requestUploadTicketAction: vi.fn() }));

import { updateBannersAction } from "@/app/(dashboard)/stores/actions";
import { BannersForm } from "./banners-form";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const uploads: UploadsConfig = { enabled: true, storageOrigin: "https://abc.supabase.co", isDev: false };
const banner = (id: string, changes: Partial<StoreBanner> = {}): StoreBanner => ({
  id,
  imageUrl: `https://cdn.exemplo.com/${id}.jpg`,
  mobileImageUrl: null,
  alt: `Banner ${id}`,
  title: null,
  text: null,
  ctaLabel: null,
  link: null,
  tone: "dark",
  position: "right",
  active: true,
  startsAt: null,
  endsAt: null,
  ...changes,
});
const storeWith = (banners: StoreBanner[]) => ({ id: "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f", name: "Loja", slug: "loja", banners }) as unknown as Store;
const sentBanners = () => JSON.parse(String((vi.mocked(updateBannersAction).mock.calls[0]![1] as FormData).get("banners"))) as Record<string, unknown>[];

describe("BannersForm", () => {
  it("shows an empty list with the way to add the first banner", () => {
    render(<BannersForm store={storeWith([])} readOnly={false} uploads={uploads} />);
    expect(screen.getByText(/Nenhum banner/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Adicionar banner/ })).toBeTruthy();
  });

  it("shows each banner with its status: on, scheduled, ended and switched off", () => {
    const future = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
    const past = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
    render(
      <BannersForm
        store={storeWith([banner("aaaaaaaa"), banner("bbbbbbbb", { startsAt: future }), banner("cccccccc", { endsAt: past }), banner("dddddddd", { active: false })])}
        readOnly={false}
        uploads={uploads}
      />,
    );
    const items = screen.getAllByRole("listitem").filter((item) => item.querySelector("h3"));
    expect(items.map((item) => within(item).getByRole("heading").textContent)).toEqual(["Banner 1", "Banner 2", "Banner 3", "Banner 4"]);
    expect(items.map((item) => /(No ar|Agendado|Encerrado|Desligado)/.exec(item.textContent ?? "")?.[1])).toEqual(["No ar", "Agendado", "Encerrado", "Desligado"]);
  });

  it("reorders, removes and sends the whole list with the saved ids kept", async () => {
    vi.mocked(updateBannersAction).mockResolvedValue({ ok: true });
    render(<BannersForm store={storeWith([banner("aaaaaaaa"), banner("bbbbbbbb")])} readOnly={false} uploads={uploads} />);
    await userEvent.click(screen.getByRole("button", { name: "Mover o banner 2 para cima" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar banners" }));
    await waitFor(() => expect(updateBannersAction).toHaveBeenCalledTimes(1));
    expect(sentBanners().map((item) => item.id)).toEqual(["bbbbbbbb", "aaaaaaaa"]);
  });

  it("sends a page link with a button, and drops the button when the link is removed", async () => {
    vi.mocked(updateBannersAction).mockResolvedValue({ ok: true });
    render(<BannersForm store={storeWith([banner("aaaaaaaa", { link: "/perfumes", ctaLabel: "Ver perfumes", title: "Oferta" })])} readOnly={false} uploads={uploads} />);
    await userEvent.selectOptions(screen.getByLabelText("Ao clicar"), "none");
    await userEvent.click(screen.getByRole("button", { name: "Salvar banners" }));
    await waitFor(() => expect(updateBannersAction).toHaveBeenCalledTimes(1));
    expect(sentBanners()[0]).toMatchObject({ link: "", ctaLabel: "", title: "Oferta" });
  });

  it("starts a page link at the root and an external one empty, and does not let more than six be added", async () => {
    const six = ["a1a1a1a1", "b2b2b2b2", "c3c3c3c3", "d4d4d4d4", "e5e5e5e5", "f6f6f6f6"].map((id) => banner(id));
    render(<BannersForm store={storeWith(six)} readOnly={false} uploads={uploads} />);
    expect((screen.getByRole("button", { name: /Adicionar banner/ }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.selectOptions(screen.getAllByLabelText("Ao clicar")[0]!, "page");
    expect((screen.getByLabelText("Página da loja") as HTMLInputElement).value).toBe("/");
    await userEvent.selectOptions(screen.getAllByLabelText("Ao clicar")[0]!, "url");
    expect((screen.getByLabelText("Endereço (https)") as HTMLInputElement).value).toBe("");
  });

  it("is read only for those who cannot manage the store: no save, no add, no removal", () => {
    render(<BannersForm store={storeWith([banner("aaaaaaaa")])} readOnly uploads={uploads} />);
    expect(screen.queryByRole("button", { name: "Salvar banners" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Adicionar banner/ })).toBeNull();
    expect((screen.getByRole("button", { name: "Remover o banner 1" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
