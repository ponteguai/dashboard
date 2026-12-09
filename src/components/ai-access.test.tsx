import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const state = vi.hoisted(() => ({ permissions: new Set<string>(["ai_access:manage"]), access: null as unknown }));

// The switch imports a Server Action; only the initial (closed) markup is rendered here
vi.mock("@/app/(dashboard)/settings/ai-access/actions", () => ({ setAiAccessAction: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ tenant: { tenantId: "t1", tenantName: "Loja & Cia" }, can: (permission: string) => state.permissions.has(permission) }),
}));
vi.mock("@/lib/api/ai-access-cache", () => ({ getAiAccess: async () => state.access }));

import AiAccessPage from "@/app/(dashboard)/settings/ai-access/page";
import ConnectAiPage from "@/app/(dashboard)/settings/connect-ai/page";
import { AiAccessSwitch } from "@/components/ai/ai-access-switch";
import { ConnectGuideView } from "@/components/ai/connect-guide";
import { AuditList } from "@/components/audit/audit-list";
import { buildConnectGuide } from "@/lib/domain/ai-connect";
import type { AiAccess, AuditLog } from "@/lib/api/types";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const URL_ = "https://api.ponteguai.test/mcp";
const access = (enabled: boolean, available = true): AiAccess => ({ enabled, updatedAt: enabled ? "2026-12-07T15:00:00.000Z" : null, mcp: { available, url: available ? URL_ : null } });

beforeEach(() => {
  state.permissions = new Set(["ai_access:manage"]);
  state.access = access(false);
});

describe("AiAccessSwitch", () => {
  it("renders an accessible switch labelled with the permission text, reflecting the server state", () => {
    const off = html(<AiAccessSwitch enabled={false} />);
    expect(off).toContain('role="switch"');
    expect(off).toContain("Permitir que assistentes de IA acessem esta empresa");
    expect(off).not.toContain('checked=""');
    expect(off).toContain("Desligado");
    const on = html(<AiAccessSwitch enabled />);
    expect(on).toContain('checked=""');
    expect(on).toContain("Ligado");
    expect(on).not.toContain("Desligado");
  });

  it("asks for confirmation only after a click (the dialog is closed at first)", () => {
    expect(html(<AiAccessSwitch enabled={false} />)).not.toContain("privacidade");
  });
});

describe("AI access page", () => {
  it("is for owners only", async () => {
    state.permissions = new Set(["audit:read", "billing:manage"]);
    const output = html(await AiAccessPage());
    expect(output).toContain("Acesso restrito");
    expect(output).not.toContain('role="switch"');
  });

  it("explains what it enables and what it never does, with the switch off by default", async () => {
    const output = html(await AiAccessPage());
    expect(output).toContain('role="switch"');
    expect(output).toContain("Loja &amp; Cia");
    for (const text of ["Produtos", "Pedidos e envios", "Clientes", "Pedidos sob consulta", "Reembolsos", "Equipe e convites", "Credenciais", "Atividade", "Dados pessoais de compradores", "Somente o proprietário"]) {
      expect(output, text).toContain(text);
    }
    expect(output).toContain("Desligado");
    expect(output).not.toContain('href="/settings/connect-ai"');
  });

  it("links to 'Conectar IA' once it is on", async () => {
    state.access = access(true);
    const output = html(await AiAccessPage());
    expect(output).toContain('href="/settings/connect-ai"');
    expect(output).toContain("Ligado");
  });

  it("shows a neutral note and no switch when the platform has the MCP server off", async () => {
    state.access = access(false, false);
    const output = html(await AiAccessPage());
    expect(output).toContain("Não disponível neste ambiente");
    expect(output).not.toContain('role="switch"');
  });
});

describe("Connect AI page", () => {
  it("is for owners only (the address comes from an owner-only route)", async () => {
    state.permissions = new Set(["read"]);
    expect(html(await ConnectAiPage())).toContain("Acesso restrito");
  });

  it("shows the exact address, the clients and the guidance when AI access is on", async () => {
    state.access = access(true);
    const output = html(await ConnectAiPage());
    expect(output).toContain(`>${URL_}<`);
    expect(output).toContain("Copiar endereço");
    for (const text of ["Claude", "Cursor", ".cursor/mcp.json", "VS Code", ".vscode/mcp.json", "mcp-remote", "não testada", "O que você vê ao entrar", "Como desconectar", "Cadastre 3 produtos", "prompt injection", "menor privilégio"]) {
      expect(output, text).toContain(text);
    }
    expect(output).not.toContain("O acesso por IA está desligado");
  });

  it("warns when the switch is still off and when the platform has no MCP server", async () => {
    expect(html(await ConnectAiPage())).toContain("O acesso por IA está desligado");
    state.access = access(false, false);
    const output = html(await ConnectAiPage());
    expect(output).toContain("Não disponível neste ambiente");
    expect(output).not.toContain("mcp-remote");
  });
});

describe("ConnectGuideView", () => {
  it("escapes everything and puts the address in each snippet", () => {
    const output = html(<ConnectGuideView guide={buildConnectGuide(URL_)} />);
    expect(output.split(URL_).length - 1).toBeGreaterThanOrEqual(5);
    expect(output).toContain("claude mcp add --transport http ponteguai " + URL_);
    expect(output).toContain("&quot;mcpServers&quot;");
    expect(output).not.toContain("dangerouslySetInnerHTML");
  });
});

describe("AuditList with AI clients", () => {
  const log = (over: Partial<AuditLog> = {}): AuditLog => ({
    id: "a1",
    storeId: null,
    occurredAt: "2026-12-07T15:00:00.000Z",
    actorType: "mcp",
    actorId: "user_2abc",
    actorLabel: "a***@loja.com via Claude",
    action: "tenant.ai_access_changed",
    entityType: "tenant",
    entityId: "11111111-1111-4111-8111-111111111111",
    summary: "AI access enabled for this company",
    changes: { aiAccessEnabled: { before: false, after: true } },
    requestId: null,
    ip: null,
    userAgent: null,
    ...over,
  });

  it("marks the entry with an IA badge, the label and the humanized action", () => {
    const output = html(<AuditList logs={[log()]} />);
    expect(output).toContain(">IA<");
    expect(output).toContain("feito por um cliente de IA");
    expect(output).toContain("a***@loja.com via Claude");
    expect(output).toContain(">Acesso por IA alterado<");
    expect(output).toContain("Acesso por IA"); // field label in the changes table
    expect(output).not.toContain("aiAccessEnabled</th>");
  });

  it("does not badge other actors as AI", () => {
    expect(html(<AuditList logs={[log({ actorType: "user", actorLabel: "Ana" })]} />)).not.toContain("feito por um cliente de IA");
  });
});
