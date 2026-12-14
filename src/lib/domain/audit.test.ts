import { describe, expect, it } from "vitest";
import {
  actionLabel,
  actorDisplay,
  actorTypeLabel,
  actorTypeTone,
  AUDIT_ACTION_GROUPS,
  AUDIT_ACTION_LABELS,
  AUDIT_ACTOR_TYPES,
  changeSummary,
  dayEndIso,
  dayStartIso,
  entityHref,
  exportFileName,
  formatChangeValue,
  hasAuditFilters,
  parseAuditFilterForm,
  toAuditApiFilters,
} from "./audit";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";

describe("action labels", () => {
  it("humanizes known actions and falls back to the raw name (a newer API)", () => {
    expect(actionLabel("tenant.suspended")).toBe("Empresa suspensa pela plataforma");
    expect(actionLabel("order.refund.requested")).not.toBe("order.refund.requested");
    expect(actionLabel("something.new")).toBe("something.new");
  });

  it("labels every dotted action and groups them under prefixes the API accepts as a filter", () => {
    for (const [action, label] of Object.entries(AUDIT_ACTION_LABELS)) {
      expect(action).toMatch(/^[a-z_]+(\.[a-z_]+)+$/);
      expect(label.length).toBeGreaterThan(3);
    }
    for (const group of AUDIT_ACTION_GROUPS) {
      expect(group.label).toBeTruthy();
      expect(Object.keys(AUDIT_ACTION_LABELS).some((action) => action.startsWith(group.prefix)), group.prefix).toBe(true);
    }
  });
});

describe("actorDisplay", () => {
  it("prefers the label kept at that moment, then the integration, then the kind of actor", () => {
    expect(actorDisplay({ actorType: "user", actorLabel: "Ana", actorId: U1 })).toBe("Ana");
    expect(actorDisplay({ actorType: "webhook", actorLabel: null, actorId: "pagarme" })).toBe("Integração: pagarme");
    expect(actorDisplay({ actorType: "system", actorLabel: null, actorId: null })).toBe("Sistema");
    expect(actorDisplay({ actorType: "platform_admin", actorLabel: null, actorId: null })).toMatch(/plataforma|admin/i);
  });

  it("shows an AI client as the masked e-mail 'via' the client, with an IA badge label", () => {
    expect(actorDisplay({ actorType: "mcp", actorLabel: "a***@loja.com via Claude", actorId: "user_2abc" })).toBe("a***@loja.com via Claude");
    expect(actorDisplay({ actorType: "mcp", actorLabel: null, actorId: "user_2abc" })).toBe("IA");
    expect(actorTypeLabel("mcp")).toBe("IA");
    expect(actorTypeTone("mcp")).toBe("success");
    expect(actorTypeTone("user")).toBe("neutral");
    expect(actorTypeTone("platform_admin")).toBe("warning");
    expect(actorTypeTone("webhook")).toBe("info");
  });

  it("offers 'IA' in the actor filter and accepts it from the URL", () => {
    expect(AUDIT_ACTOR_TYPES).toContain("mcp");
    expect(parseAuditFilterForm({ actorType: "mcp" })).toEqual({ actorType: "mcp" });
    expect(toAuditApiFilters({ actorType: "mcp" })).toMatchObject({ actorType: "mcp" });
  });

  it("humanizes the customer privacy (LGPD) actions and the counts they record, linking to the customer", () => {
    expect(actionLabel("customer.exported")).toBe("Dados pessoais do cliente exportados");
    expect(actionLabel("customer.erased")).toBe("Dados pessoais do cliente removidos (LGPD)");
    const summary = changeSummary({ orders: { after: 2 }, conversations: { after: 1 }, messages: { after: 14 }, orderRequests: { after: 0 } }, "customer");
    expect(summary.rows.map((row) => [row.label, row.after])).toEqual([["Pedidos", "2"], ["Conversas", "1"], ["Mensagens", "14"], ["Pedidos sob consulta", "0"]]);
    expect(entityHref({ entityType: "customer", entityId: U1, storeId: null, changes: null })).toBe(`/customers/${U1}`);
  });

  it("humanizes the AI-access change and its field", () => {
    expect(actionLabel("tenant.ai_access_changed")).toBe("Acesso por IA alterado");
    expect(AUDIT_ACTION_GROUPS.some((group) => group.prefix === "tenant.ai_access")).toBe(true);
    const summary = changeSummary({ aiAccessEnabled: { before: false, after: true } }, "tenant");
    expect(summary.rows).toEqual([{ key: "aiAccessEnabled", label: "Acesso por IA", hasBefore: true, hasAfter: true, before: "Não", after: "Sim", truncated: false }]);
  });
});

describe("entityHref", () => {
  const log = (entityType: string, entityId: string | null, over: { storeId?: string | null; changes?: Record<string, unknown> | null } = {}) => ({
    entityType,
    entityId,
    storeId: over.storeId ?? null,
    changes: over.changes ?? null,
  });

  it("links the screens that exist", () => {
    expect(entityHref(log("order", U1))).toBe(`/orders/${U1}`);
    expect(entityHref(log("refund", U2, { changes: { orderId: { after: U1 } } }))).toBe(`/orders/${U1}`);
    expect(entityHref(log("shipment", U2, { changes: { orderId: { before: U1, after: U1 } } }))).toBe(`/orders/${U1}`);
    expect(entityHref(log("product", U1))).toBe(`/products/${U1}`);
    expect(entityHref(log("store", U1))).toBe(`/stores/${U1}`);
    expect(entityHref(log("domain", U2, { storeId: U1 }))).toBe(`/stores/${U1}?tab=appearance`);
    expect(entityHref(log("member", U1))).toBe("/team");
    expect(entityHref(log("subscription", null))).toBe("/settings/billing");
  });

  it("never builds a link from something that is not a real id", () => {
    expect(entityHref(log("order", "../../admin"))).toBeNull();
    expect(entityHref(log("order", null))).toBeNull();
    expect(entityHref(log("refund", U2, { changes: { orderId: { after: "javascript:alert(1)" } } }))).toBeNull();
    expect(entityHref(log("domain", U2, { storeId: "x" }))).toBeNull();
    expect(entityHref(log("unknown_kind", U1))).toBeNull();
  });
});

describe("changeSummary", () => {
  it("tables before -> after per field, humanized, for updates", () => {
    const { rows, showBefore, showAfter, redacted } = changeSummary(
      { status: { before: "pending_payment", after: "paid" }, totalCents: { before: 1000, after: 12345 }, primaryColor: { before: null, after: "#fff" } },
      "order",
    );
    expect(rows.map((row) => [row.label, row.before, row.after])).toEqual([
      ["Status", "Aguardando pagamento", "Pago"],
      ["Total", formatChangeValue("totalCents", 1000), formatChangeValue("totalCents", 12345)],
      ["Cor principal", "—", "#fff"],
    ]);
    expect([showBefore, showAfter, redacted]).toEqual([true, true, []]);
  });

  it("creates show only 'depois' and deletes only 'antes'", () => {
    const created = changeSummary({ name: { after: "Loja" }, active: { after: true } });
    expect(created).toMatchObject({ showBefore: false, showAfter: true });
    expect(created.rows.map((row) => [row.hasBefore, row.hasAfter])).toEqual([[false, true], [false, true]]);
    const deleted = changeSummary({ name: { before: "Loja" } });
    expect(deleted).toMatchObject({ showBefore: true, showAfter: false });
    expect(deleted.rows[0]).toMatchObject({ hasBefore: true, hasAfter: false, before: "Loja" });
  });

  it("marks truncated values, including a long text that kept nothing", () => {
    const { rows, showAfter } = changeSummary({ description: { before: "a…", after: "b…", truncated: true }, systemPrompt: { truncated: true } });
    expect(rows.map((row) => [row.key, row.truncated])).toEqual([["description", true], ["systemPrompt", true]]);
    expect(rows[1]).toMatchObject({ hasBefore: false, hasAfter: false });
    expect(showAfter).toBe(true);
  });

  it("lists redacted fields by label (fallback: the raw name) and never as table rows", () => {
    const summary = changeSummary({ name: { before: "A", after: "B" }, redactedFields: ["contactEmail", "shippingAddress", "newField"] });
    expect(summary.redacted).toEqual(["E-mail de contato", "Endereço de entrega", "newField"]);
    expect(summary.rows.map((row) => row.key)).toEqual(["name"]);
    expect(changeSummary({ redactedFields: ["notes"] })).toMatchObject({ rows: [], redacted: ["Observações"] });
  });

  it("formats values per field: money, booleans, lists, refund reasons; unknown keys keep their raw name", () => {
    expect(formatChangeValue("amountCents", 5000)).toMatch(/R\$\s*50,00/);
    expect(formatChangeValue("visible", true)).toBe("Sim");
    expect(formatChangeValue("note", "")).toBe("—");
    expect(formatChangeValue("enabledTools", ["a", "b"])).toBe("a, b");
    expect(formatChangeValue("paymentStatus", "partially_refunded")).toBe("Reembolsado em parte");
    expect(formatChangeValue("reason", "fraud", "refund")).toBe("Suspeita de fraude");
    expect(changeSummary({ brandNew: { after: 1 } }).rows[0]).toMatchObject({ label: "brandNew", after: "1" });
  });

  it("shows a plain value as 'depois' instead of failing on an unexpected shape; empty without changes", () => {
    expect(changeSummary({ status: "paid" }, "order").rows[0]).toMatchObject({ hasBefore: false, after: "Pago" });
    expect(changeSummary(null)).toEqual({ rows: [], redacted: [], showBefore: false, showAfter: false });
    expect(changeSummary({})).toMatchObject({ rows: [] });
  });
});

describe("filters", () => {
  it("keeps valid values, trims, and drops anything the API would not accept", () => {
    const form = parseAuditFilterForm({
      actor: " ana ",
      actorType: "webhook",
      action: "Order.Refund",
      entityType: "refund",
      entityId: U1,
      storeId: U2,
      from: "2026-12-01",
      to: "2026-12-07",
    });
    expect(form).toEqual({ actor: "ana", actorType: "webhook", action: "order.refund", entityType: "refund", entityId: U1, storeId: U2, from: "2026-12-01", to: "2026-12-07" });
    expect(parseAuditFilterForm({ actorType: "root", action: "a b", entityType: "x/y", storeId: "nope", from: "01/12/2026", to: "2026-02-31" })).toEqual({});
    expect(parseAuditFilterForm({ actor: "x".repeat(81), entityId: "a b" })).toEqual({});
    expect(parseAuditFilterForm({ action: ["order.", "other"] })).toEqual({ action: "order." });
  });

  it("drops an inverted range's end instead of matching nothing", () => {
    expect(parseAuditFilterForm({ from: "2026-12-10", to: "2026-12-01" })).toEqual({ from: "2026-12-10" });
  });

  it("sends whole Brasília days to the API", () => {
    expect(dayStartIso("2026-12-07")).toBe("2026-12-07T03:00:00.000Z");
    expect(dayEndIso("2026-12-07")).toBe("2026-12-08T02:59:59.999Z");
    expect(toAuditApiFilters({ action: "order.", from: "2026-12-07", to: "2026-12-07" })).toEqual({ action: "order.", from: "2026-12-07T03:00:00.000Z", to: "2026-12-08T02:59:59.999Z" });
    expect(toAuditApiFilters({})).toEqual({});
    expect(hasAuditFilters({})).toBe(false);
    expect(hasAuditFilters({ actor: "a" })).toBe(true);
  });

  it("names the export after the day in Brasília", () => {
    expect(exportFileName(new Date("2026-12-07T01:30:00Z"))).toBe("atividade-2026-12-06.csv"); // still the 6th in São Paulo
    expect(exportFileName(new Date("2026-12-07T15:00:00Z"))).toBe("atividade-2026-12-07.csv");
  });
});
