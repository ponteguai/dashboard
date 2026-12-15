// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { OrderReview, ReviewSummary, Store } from "@/lib/api/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/app/(dashboard)/stores/actions", () => ({ updateStoreAction: vi.fn() }));
vi.mock("@/app/(dashboard)/stores/upload-actions", () => ({ requestUploadTicketAction: vi.fn() }));

import { StoreSettingsForm } from "@/components/stores/store-settings-form";
import { visibleNav } from "@/lib/nav/items";
import { ReviewList } from "./review-list";
import { ReviewSummaryCard } from "./review-summary-card";
import { Stars } from "./stars";

afterEach(cleanup);

const review = (changes: Partial<OrderReview> = {}): OrderReview => ({
  id: "r1",
  storeId: "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f",
  storeName: "Casa del Raro",
  orderId: "3f2a9c10-1d2b-4c3d-8e9f-0a1b2c3d4e5f",
  reference: "3F2A9C10",
  buyerName: "Maria Souza",
  rating: 4,
  comment: "Chegou rápido!",
  createdAt: "2026-12-20T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
  ...changes,
});

describe("Stars", () => {
  it("says the rating in words and draws five stars", () => {
    render(<Stars rating={1} />);
    expect(screen.getByRole("img", { name: "1 de 5 estrela" })).toBeTruthy();
    cleanup();
    render(<Stars rating={4} />);
    const stars = screen.getByRole("img", { name: "4 de 5 estrelas" });
    expect(stars.querySelectorAll("svg")).toHaveLength(5);
    expect(stars.querySelectorAll("svg.fill-amber-400")).toHaveLength(4);
  });
});

describe("ReviewList", () => {
  it("shows the stars, the order, the buyer, the store and the comment as plain text", () => {
    render(<ReviewList reviews={[review(), review({ id: "r2", comment: "<b>negrito</b>" })]} />);
    expect(screen.getAllByRole("link", { name: "#3F2A9C10" })[0]!.getAttribute("href")).toBe("/orders/3f2a9c10-1d2b-4c3d-8e9f-0a1b2c3d4e5f");
    expect(screen.getAllByText("Maria Souza")).toHaveLength(2);
    expect(screen.getByText("Chegou rápido!")).toBeTruthy();
    expect(screen.getByText("<b>negrito</b>")).toBeTruthy();
  });

  it("says so when the buyer wrote nothing or was erased", () => {
    render(<ReviewList reviews={[review({ comment: null }), review({ id: "r2", buyerName: null, comment: null })]} />);
    expect(screen.getAllByText("Sem comentário.")).toHaveLength(2);
    expect(screen.getByText("Cliente apagado (LGPD)")).toBeTruthy();
  });
});

describe("ReviewSummaryCard", () => {
  const summary: ReviewSummary = { count: 4, average: 3.8, distribution: { "1": 1, "2": 0, "3": 0, "4": 1, "5": 2 } };

  it("shows the average, the count and one bar per star", () => {
    render(<ReviewSummaryCard summary={summary} />);
    expect(screen.getByText("3,8")).toBeTruthy();
    expect(screen.getByText("4 avaliações")).toBeTruthy();
    const rows = within(screen.getByRole("list", { name: "Avaliações por número de estrelas" })).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual(["5 estrelas2", "4 estrelas1", "3 estrelas0", "2 estrelas0", "1 estrela1"]);
  });

  it("shows a dash without reviews", () => {
    render(<ReviewSummaryCard summary={{ count: 0, average: null, distribution: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 } }} />);
    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.getByText("0 avaliações")).toBeTruthy();
  });
});

describe("navigation and settings", () => {
  it("has Avaliações in the main menu for every role", () => {
    for (const role of ["owner", "admin", "operator", "support"] as const) {
      const links = visibleNav(role).flatMap((group) => group.items.map((item) => item.href));
      expect(links, role).toContain("/reviews");
    }
  });

  it("has the review request switches: e-mail on and WhatsApp off unless the store says otherwise", () => {
    const store = { id: "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f", name: "Loja", slug: "loja", status: "active", banners: [], notifyBuyersReviewEmail: true, notifyBuyersReviewWhatsapp: false } as unknown as Store;
    render(<StoreSettingsForm store={store} readOnly={false} uploads={{ enabled: false, storageOrigin: null, isDev: false }} />);
    expect((screen.getByRole("switch", { name: /Pedir a avaliação por e-mail/ }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("switch", { name: /Pedir a avaliação por WhatsApp/ }) as HTMLInputElement).checked).toBe(false);
  });
});
