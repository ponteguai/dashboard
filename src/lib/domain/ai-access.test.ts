import { describe, expect, it } from "vitest";
import type { AiAccess } from "@/lib/api/types";
import { AI_ACCESS_NOTES, AI_CAN_DO, AI_CANNOT_DO, aiAccessErrorMessage, aiAccessState, aiAccessSuccessMessage, DISABLE_CONFIRM, ENABLE_CONFIRM, showsConnectEntry } from "./ai-access";

const access = (over: Partial<AiAccess> & { available?: boolean } = {}): AiAccess => ({
  enabled: over.enabled ?? false,
  updatedAt: null,
  mcp: { available: over.available ?? true, url: (over.available ?? true) ? "https://api.test/mcp" : null },
});

describe("aiAccessState", () => {
  it("lets the platform switch win, then the company's", () => {
    expect(aiAccessState(access({ available: false, enabled: true }))).toBe("unavailable");
    expect(aiAccessState(access({ enabled: false }))).toBe("off");
    expect(aiAccessState(access({ enabled: true }))).toBe("on");
  });
});

describe("showsConnectEntry", () => {
  it("shows 'Conectar IA' only while the connection can work", () => {
    expect(showsConnectEntry(access({ enabled: true }))).toBe(true);
    expect(showsConnectEntry(access({ enabled: false }))).toBe(false);
    expect(showsConnectEntry(access({ enabled: true, available: false }))).toBe(false);
    expect(showsConnectEntry(null)).toBe(false);
    expect(showsConnectEntry(undefined)).toBe(false);
  });
});

describe("aiAccessErrorMessage", () => {
  it("has a specific message for the errors an owner can hit, per direction", () => {
    expect(aiAccessErrorMessage("forbidden", true)).toMatch(/proprietário.*ligar/);
    expect(aiAccessErrorMessage("forbidden", false)).toMatch(/proprietário.*desligar/);
    expect(aiAccessErrorMessage("tenant_suspended", true)).toMatch(/suspensa/);
    expect(aiAccessErrorMessage("conflict", false)).toMatch(/ao mesmo tempo/);
    expect(aiAccessErrorMessage("not_found", true)).toMatch(/Empresa não encontrada/);
  });

  it("defers to the generic text for anything else", () => {
    expect(aiAccessErrorMessage("internal_error", true)).toBeNull();
    expect(aiAccessErrorMessage(undefined, false)).toBeNull();
  });
});

describe("copy", () => {
  it("says what the owner agrees to (privacy, role, audit, owner only) and what stays out", () => {
    const notes = AI_ACCESS_NOTES.join(" ");
    expect(notes).toMatch(/permissões de quem entra/);
    expect(notes).toMatch(/Atividade/);
    expect(notes).toMatch(/Dados pessoais de compradores/);
    expect(notes).toMatch(/Somente o proprietário/);
    expect(AI_CAN_DO.join(" ")).toMatch(/Produtos.*Pedidos e envios.*Clientes.*loja.*Pedidos sob consulta/s);
    expect(AI_CANNOT_DO.join(" ")).toMatch(/Reembolsos.*cobrança.*Equipe.*Credenciais/s);
  });

  it("confirmations spell out the consequence", () => {
    expect(ENABLE_CONFIRM.description).toMatch(/dados pessoais/);
    expect(DISABLE_CONFIRM.description).toMatch(/imediatamente/);
    expect(aiAccessSuccessMessage(true)).toMatch(/ligado/);
    expect(aiAccessSuccessMessage(false)).toMatch(/desligado/);
  });
});
