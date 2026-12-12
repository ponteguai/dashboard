// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/hooks/use-toast", () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() });
  return { toast };
});

import { CustomFrontendCard } from "./custom-frontend-card";
import { toast } from "@/hooks/use-toast";

const props = { slug: "minha-loja", storeName: "Minha Loja", mcpUrl: "https://mcp.ponteguai.com.br/stores/minha-loja/mcp", externalFrontendUrl: null as string | null };

function setClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("CustomFrontendCard", () => {
  it("copies the prompt with a confirmation", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard(writeText);
    render(<CustomFrontendCard {...props} />);

    fireEvent.click(screen.getByRole("button", { name: "Copiar prompt" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Prompt copiado."));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining(props.mcpUrl));
    expect(writeText.mock.calls[0]![0]).toBe((screen.getByLabelText("Prompt para a ferramenta de IA") as HTMLTextAreaElement).value);
    expect(screen.getByText("Prompt copiado.").getAttribute("aria-live")).toBe("polite");
  });

  it("selects the text and says so when the clipboard is unavailable", async () => {
    setClipboard(() => Promise.reject(new Error("denied")));
    render(<CustomFrontendCard {...props} />);

    fireEvent.click(screen.getByRole("button", { name: "Copiar prompt" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText("Prompt para a ferramenta de IA"));
  });

  it("warns that the manual design is not shown when the store already has an external frontend", () => {
    const { rerender } = render(<CustomFrontendCard {...props} />);
    expect(screen.queryByText("Esta loja já usa um front externo")).toBeNull();

    rerender(<CustomFrontendCard {...props} externalFrontendUrl="https://loja.exemplo.com" />);
    expect(screen.getByText("Esta loja já usa um front externo")).toBeTruthy();
    expect(screen.getByText("https://loja.exemplo.com")).toBeTruthy();
  });
});
