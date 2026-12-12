// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const TENANT_ID = "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/app/admin/actions", () => ({ deleteTenantAction: vi.fn(), getTenantDeletionAction: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { deleteTenantAction } from "@/app/admin/actions";
import { TenantDeletion } from "@/components/admin/tenant-deletion";
import type { AdminTenantDeletion } from "@/lib/api/types";

const KEYS = ["billing", "secrets", "whatsapp", "domains", "storage", "data"] as const;
const deletion = (over: Partial<AdminTenantDeletion> = {}): AdminTenantDeletion => ({
  tenantId: TENANT_ID,
  tenantName: "Loja da Maria",
  requestedBy: "user_admin",
  status: "failed",
  steps: KEYS.map((key, index) => ({ key, done: index < 3 })),
  completedSteps: ["billing", "secrets", "whatsapp"],
  report: {},
  lastError: "domains: Vercel refused the request",
  attempts: 1,
  requestedAt: "2026-12-11T12:00:00.000Z",
  updatedAt: "2026-12-11T12:01:00.000Z",
  completedAt: null,
  resumable: true,
  ...over,
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("TenantDeletion (Zona de perigo)", () => {
  it("cannot be started while the company is active", () => {
    render(<TenantDeletion tenantId={TENANT_ID} tenantName="Loja da Maria" suspended={false} initial={null} />);
    expect(screen.getByText("Suspenda a empresa primeiro")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Excluir empresa" })).toHaveProperty("disabled", true);
  });

  it("asks for the exact name before calling the action", async () => {
    vi.mocked(deleteTenantAction).mockReturnValue(new Promise(() => undefined));
    render(<TenantDeletion tenantId={TENANT_ID} tenantName="Loja da Maria" suspended initial={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Excluir empresa" }));

    const confirm = screen.getByRole("button", { name: "Excluir definitivamente" });
    const input = screen.getByLabelText(/Digite o nome da empresa/);
    await userEvent.type(input, "loja da maria");
    expect(confirm).toHaveProperty("disabled", true);

    await userEvent.clear(input);
    await userEvent.type(input, "Loja da Maria");
    expect(confirm).toHaveProperty("disabled", false);
    await userEvent.click(confirm);
    await waitFor(() => expect(deleteTenantAction).toHaveBeenCalledWith(TENANT_ID, "Loja da Maria"));
  });

  it("shows where a failed deletion stopped and offers to resume it", () => {
    render(<TenantDeletion tenantId={TENANT_ID} tenantName="Loja da Maria" suspended initial={deletion()} />);
    expect(screen.getByText("Exclusão interrompida")).toBeTruthy();
    expect(screen.getByText(/Vercel refused the request/)).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("50");
    expect(screen.getByRole("button", { name: "Retomar exclusão" })).toHaveProperty("disabled", false);
  });
});
