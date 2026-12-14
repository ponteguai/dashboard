import { describe, expect, it } from "vitest";
import { AGENT_TOOLS } from "@/lib/api/types";
import {
  AGENT_PROMPT_MAX,
  AGENT_PROMPT_TEMPLATE,
  CHANNEL_STATUS,
  CONVERSATION_STATUS,
  contactLabel,
  contactPhoneSuggestions,
  conversationActions,
  formatPhone,
  normalizeTools,
  qrImageSrc,
  sanitizePairingCode,
  SENDER_LABEL,
  TOOL_INFO,
  toolsSummary,
  unfilledTemplateParts,
  whatsappLink,
} from "./assistant";
import { statusMeta } from "./status";

describe("contactPhoneSuggestions", () => {
  const channel = (overrides: Partial<Parameters<typeof contactPhoneSuggestions>[1][number]> = {}) => ({ storeId: "s1", name: "Vendas", status: "connected" as const, phoneNumber: "554599990000", agentId: "a1", ...overrides });
  const agents = [{ id: "a1", name: "Sofia" }];

  it("offers the readable numbers of the store's connected channels, with the channel and its agent", () => {
    expect(contactPhoneSuggestions("s1", [channel(), channel({ name: "Suporte", phoneNumber: "5545911112222", agentId: null })], agents)).toEqual([
      { phone: "+55 45 9999-0000", label: "Vendas · agente Sofia" },
      { phone: "+55 45 91111-2222", label: "Suporte" },
    ]);
  });

  it("skips other stores, channels that are not connected, channels without a number and repeated numbers", () => {
    const list = [channel({ storeId: "s2" }), channel({ status: "disconnected" }), channel({ phoneNumber: null }), channel({ phoneNumber: "55" }), channel(), channel({ name: "Cópia", phoneNumber: "+55 45 9999-0000" })];
    expect(contactPhoneSuggestions("s1", list, agents).map((item) => item.label)).toEqual(["Vendas · agente Sofia"]);
  });
});

describe("agent prompt template", () => {
  it("covers what a sales agent needs and fits the API limit", () => {
    expect(AGENT_PROMPT_TEMPLATE.length).toBeLessThanOrEqual(AGENT_PROMPT_MAX);
    for (const section of ["Tom de voz", "Horário de atendimento", "Pagamento", "Entrega e prazos", "Trocas e devoluções", "Perguntas frequentes"]) {
      expect(AGENT_PROMPT_TEMPLATE).toContain(section);
    }
  });

  it("counts the bracketed parts still to fill in", () => {
    expect(unfilledTemplateParts(AGENT_PROMPT_TEMPLATE)).toBeGreaterThan(0);
    expect(unfilledTemplateParts("Horário: [Ex.: 9h às 18h]\nPix [x]")).toBe(1);
    expect(unfilledTemplateParts("Horário: 9h às 18h, segunda a sexta.")).toBe(0);
  });
});

describe("tool descriptions", () => {
  it("describe exactly the tools the API supports, in pt-BR", () => {
    expect(Object.keys(TOOL_INFO).sort()).toEqual([...AGENT_TOOLS].sort());
    for (const tool of AGENT_TOOLS) {
      expect(TOOL_INFO[tool].label.length).toBeGreaterThan(3);
      expect(TOOL_INFO[tool].description.length).toBeGreaterThan(30);
    }
  });

  it("normalizes a tool list to known tools, unique, in canonical order", () => {
    expect(normalizeTools(["handoff_to_human", "search_catalog", "search_catalog", "hack"])).toEqual(["search_catalog", "handoff_to_human"]);
    expect(normalizeTools([])).toEqual([]);
  });

  it("summarizes tools for lists", () => {
    expect(toolsSummary([])).toMatch(/Nenhuma/);
    expect(toolsSummary([...AGENT_TOOLS])).toBe("Todas as ferramentas");
    expect(toolsSummary(["search_catalog", "create_order"])).toBe("Consultar catálogo, Criar pedido");
  });
});

describe("status labels", () => {
  it("covers channel, conversation, request, subscription and fee statuses", () => {
    expect(Object.keys(CHANNEL_STATUS).sort()).toEqual(["connected", "connecting", "created", "disconnected"]);
    expect(Object.keys(CONVERSATION_STATUS).sort()).toEqual(["ai", "closed", "human"]);
    expect(statusMeta("channel", "connected")).toEqual({ label: "Conectado", tone: "success" });
    expect(statusMeta("conversation", "human").label).toBe("Com a equipe");
    expect(statusMeta("orderRequest", "pending").tone).toBe("warning");
    expect(statusMeta("subscription", "past_due").label).toBe("Pagamento em atraso");
    expect(statusMeta("fee", "waived").label).toBe("Isenta");
    expect(SENDER_LABEL).toEqual({ contact: "Cliente", agent: "Agente", staff: "Equipe" });
  });
});

describe("qrImageSrc", () => {
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

  it("keeps a raster data URL as is", () => {
    expect(qrImageSrc(`data:image/png;base64,${png}`)).toBe(`data:image/png;base64,${png}`);
    expect(qrImageSrc(`data:image/jpeg;base64,${png}`)).toBe(`data:image/jpeg;base64,${png}`);
  });

  it("wraps bare base64 as PNG", () => {
    expect(qrImageSrc(` ${png} `)).toBe(`data:image/png;base64,${png}`);
  });

  it("rejects anything that is not a small base64 raster image", () => {
    for (const value of [
      null,
      undefined,
      "",
      "https://evil.example/qr.png",
      "javascript:alert(1)",
      "data:text/html;base64,PHNjcmlwdD4=",
      "data:image/svg+xml;base64,PHN2Zz4=",
      `data:image/png;base64,${png}"><script>`,
      "not base64 !!",
    ]) {
      expect(qrImageSrc(value)).toBeNull();
    }
    expect(qrImageSrc("A".repeat(200_001))).toBeNull();
  });
});

describe("sanitizePairingCode", () => {
  it("accepts letters, digits and dashes only", () => {
    expect(sanitizePairingCode(" ABCD-1234 ")).toBe("ABCD-1234");
    expect(sanitizePairingCode("AB")).toBeNull();
    expect(sanitizePairingCode("<b>x</b>")).toBeNull();
    expect(sanitizePairingCode(null)).toBeNull();
  });
});

describe("contacts", () => {
  it("formats Brazilian numbers and falls back to +digits", () => {
    expect(formatPhone("5511912345678")).toBe("+55 11 91234-5678");
    expect(formatPhone("551133334444")).toBe("+55 11 3333-4444");
    expect(formatPhone("595981123456")).toBe("+595981123456");
    expect(contactLabel({ contactName: " Ana ", contactPhone: "5511912345678" })).toBe("Ana");
    expect(contactLabel({ contactName: null, contactPhone: "5511912345678" })).toBe("+55 11 91234-5678");
  });

  it("builds wa.me links from digits only", () => {
    expect(whatsappLink("+55 11 91234-5678")).toBe("https://wa.me/5511912345678");
    expect(whatsappLink("abc")).toBeNull();
  });
});

describe("conversationActions", () => {
  it("offers every other state", () => {
    expect(conversationActions("ai").map((action) => action.status)).toEqual(["human", "closed"]);
    expect(conversationActions("human").map((action) => action.status)).toEqual(["ai", "closed"]);
    expect(conversationActions("closed").map((action) => action.status)).toEqual(["ai", "human"]);
  });
});
