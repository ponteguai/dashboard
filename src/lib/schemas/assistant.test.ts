import { describe, expect, it } from "vitest";
import { parseForm } from "@/lib/actions/form";
import { badgeLabel, visibleNav } from "@/lib/nav/items";
import { approveOrderRequestSchema, createAgentSchema, createChannelSchema, parseLinePrices, staffMessageSchema, updateAgentSchema, updateChannelSchema } from "./assistant";
import { changeRoleSchema, inviteSchema } from "./team";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

const U1 = "0b0e4a3c-1c3f-4f4e-9a55-0d2f7a9f1111";
const U2 = "5a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

describe("inviteSchema", () => {
  it("normalizes the e-mail and accepts invitable roles only", () => {
    expect(parseForm(inviteSchema, form({ email: "  Ana@Empresa.COM ", role: "operator" }))).toEqual({ success: true, data: { email: "ana@empresa.com", role: "operator" } });
    expect(parseForm(inviteSchema, form({ email: "a@b.co", role: "owner" })).success).toBe(false);
    const bad = parseForm(inviteSchema, form({ email: "not-an-email", role: "support" }));
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.failure.fieldErrors?.email).toBe("E-mail: informe um endereço válido.");
  });

  it("validates role changes", () => {
    expect(changeRoleSchema.safeParse({ membershipId: U1, role: "admin" }).success).toBe(true);
    expect(changeRoleSchema.safeParse({ membershipId: "x", role: "admin" }).success).toBe(false);
    expect(changeRoleSchema.safeParse({ membershipId: U1, role: "root" }).success).toBe(false);
  });
});

describe("agent schemas", () => {
  const base = { name: " Sofia ", systemPrompt: "Seja gentil.", model: "", temperature: "0,35", enabledTools: JSON.stringify(["search_catalog", "search_catalog", "create_order"]) };

  it("parses name, prompt, temperature (comma decimals), tools (deduplicated) and the active checkbox", () => {
    const parsed = parseForm(createAgentSchema, form({ ...base, active: "on" }));
    expect(parsed).toEqual({
      success: true,
      data: { name: "Sofia", systemPrompt: "Seja gentil.", model: null, temperature: 0.35, enabledTools: ["search_catalog", "create_order"], active: true },
    });
    expect(parseForm(createAgentSchema, form(base))).toMatchObject({ success: true, data: { active: false } });
  });

  it("enforces the API limits: prompt 8000, temperature 0..1, model format, known tools", () => {
    expect(parseForm(createAgentSchema, form({ ...base, systemPrompt: "x".repeat(8001) })).success).toBe(false);
    expect(parseForm(createAgentSchema, form({ ...base, systemPrompt: "x".repeat(8000) })).success).toBe(true);
    expect(parseForm(createAgentSchema, form({ ...base, temperature: "1.5" })).success).toBe(false);
    expect(parseForm(createAgentSchema, form({ ...base, temperature: "abc" })).success).toBe(false);
    expect(parseForm(createAgentSchema, form({ ...base, model: "gpt 4o" })).success).toBe(false);
    expect(parseForm(createAgentSchema, form({ ...base, model: "gpt-4o-mini" })).success).toBe(true);
    expect(parseForm(createAgentSchema, form({ ...base, enabledTools: JSON.stringify(["rm_rf"]) })).success).toBe(false);
    expect(parseForm(createAgentSchema, form({ ...base, name: "" })).success).toBe(false);
  });

  it("allows an agent without tools and requires an id on update", () => {
    expect(parseForm(createAgentSchema, form({ ...base, enabledTools: "[]" }))).toMatchObject({ success: true, data: { enabledTools: [] } });
    expect(parseForm(updateAgentSchema, form({ ...base, agentId: U1 })).success).toBe(true);
    expect(parseForm(updateAgentSchema, form(base)).success).toBe(false);
  });
});

describe("channel schemas", () => {
  const base = { storeId: U1, name: "Atendimento", integration: "baileys", agentId: "" };

  it("accepts a QR channel without credentials and maps a blank agent to null", () => {
    expect(parseForm(createChannelSchema, form(base))).toMatchObject({ success: true, data: { integration: "baileys", agentId: null } });
    expect(parseForm(createChannelSchema, form({ ...base, agentId: U2 }))).toMatchObject({ success: true, data: { agentId: U2 } });
    expect(parseForm(createChannelSchema, form({ ...base, agentId: "nope" })).success).toBe(false);
  });

  it("requires the Meta credentials for the official integration", () => {
    const missing = parseForm(createChannelSchema, form({ ...base, integration: "cloud" }));
    expect(missing.success).toBe(false);
    if (!missing.success) expect(Object.keys(missing.failure.fieldErrors ?? {}).sort()).toEqual(["accessToken", "phoneNumberId"]);
    expect(parseForm(createChannelSchema, form({ ...base, integration: "cloud", accessToken: "EAAG1234567890", phoneNumberId: "123456789", businessId: "" })).success).toBe(true);
    expect(parseForm(createChannelSchema, form({ ...base, integration: "sms" })).success).toBe(false);
  });

  it("updates name and agent", () => {
    expect(parseForm(updateChannelSchema, form({ channelId: U1, name: "Novo", agentId: "" }))).toEqual({ success: true, data: { channelId: U1, name: "Novo", agentId: null } });
  });
});

describe("staffMessageSchema", () => {
  it("trims and limits the reply to 2000 characters", () => {
    expect(parseForm(staffMessageSchema, form({ conversationId: U1, text: "  Olá!  " }))).toEqual({ success: true, data: { conversationId: U1, text: "Olá!" } });
    expect(parseForm(staffMessageSchema, form({ conversationId: U1, text: "   " })).success).toBe(false);
    expect(parseForm(staffMessageSchema, form({ conversationId: U1, text: "x".repeat(2001) })).success).toBe(false);
  });
});

describe("order request approval", () => {
  it("parses one price per line in centavos", () => {
    expect(parseForm(approveOrderRequestSchema, form({ requestId: U1, unitPricesCents: "[1500,0,99900]" }))).toEqual({ success: true, data: { requestId: U1, unitPricesCents: [1500, 0, 99900] } });
  });

  it("rejects empty, negative, fractional or non-numeric prices", () => {
    for (const prices of ["[]", "[-1]", "[1.5]", '["10"]', "[null]", "oops"]) {
      expect(parseForm(approveOrderRequestSchema, form({ requestId: U1, unitPricesCents: prices })).success).toBe(false);
    }
  });

  it("turns typed reais into centavos and points at the first bad line", () => {
    expect(parseLinePrices(["10,50", "1.234,00", "0"])).toEqual({ ok: true, cents: [1050, 123400, 0] });
    expect(parseLinePrices(["10", "", "5"])).toEqual({ ok: false, index: 1 });
    expect(parseLinePrices(["abc"])).toEqual({ ok: false, index: 0 });
    expect(parseLinePrices([])).toEqual({ ok: true, cents: [] });
  });
});

describe("sidebar badges", () => {
  it("formats counters: hidden for zero, capped at 99+", () => {
    expect(badgeLabel(0)).toBeNull();
    expect(badgeLabel(undefined)).toBeNull();
    expect(badgeLabel(7)).toBe("7");
    expect(badgeLabel(99)).toBe("99");
    expect(badgeLabel(100)).toBe("99+");
  });

  it("attaches the counters to conversations and order requests only", () => {
    const items = visibleNav("owner").flatMap((group) => group.items);
    expect(items.filter((item) => item.badge).map((item) => [item.href, item.badge])).toEqual([
      ["/conversations", "conversationsWithStaff"],
      ["/order-requests", "pendingOrderRequests"],
    ]);
  });
});
