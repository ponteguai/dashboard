import { describe, expect, it } from "vitest";
import { changeSummary, actionLabel, fieldLabel } from "./audit";
import {
  credentialModeBadge,
  describeModeChange,
  PAYMENTS_MODE_META,
  parseTestFilter,
  refundCopy,
  storeTestWarning,
  STRONG_TEST_WARNING,
  testFilterQuery,
  testOrdersLabel,
  testOrdersNote,
} from "./test-mode";

describe("credentialModeBadge", () => {
  it("maps the key mode to the Pagamentos badge (amber sandbox, green production)", () => {
    expect(credentialModeBadge("test")).toEqual({ label: "Chave de teste (sandbox)", tone: "warning" });
    expect(credentialModeBadge("live")).toEqual({ label: "Chave de produção", tone: "success" });
  });

  it("claims nothing while there is no mode (not configured, or an API without test mode)", () => {
    expect(credentialModeBadge(null)).toBeNull();
    expect(credentialModeBadge(undefined)).toBeNull();
  });
});

describe("PAYMENTS_MODE_META", () => {
  it("has a badge for every store payments mode", () => {
    expect(PAYMENTS_MODE_META.test).toEqual({ label: "Modo de teste", tone: "warning" });
    expect(PAYMENTS_MODE_META.live.tone).toBe("success");
    expect(PAYMENTS_MODE_META.none.tone).toBe("neutral");
  });
});

describe("describeModeChange", () => {
  it("warns loudly when a test store goes to production: new orders are real, old test orders stay test", () => {
    const notice = describeModeChange("test", "live")!;
    expect(notice.tone).toBe("warning");
    expect(notice.text).toContain("A partir de agora os pedidos serão reais");
    expect(notice.text).toContain("continuam marcados como teste");
  });

  it("warns when a production store goes to a test key: new orders are test and leave the revenue", () => {
    const notice = describeModeChange("live", "test")!;
    expect(notice.tone).toBe("warning");
    expect(notice.text).toContain("pedidos novos serão de teste e não entram no faturamento");
  });

  it("says which mode a first key was detected as, without a switch warning", () => {
    expect(describeModeChange(null, "test")).toMatchObject({ tone: "info", title: expect.stringContaining("Chave de teste (sandbox) detectada") });
    expect(describeModeChange(null, "live")).toMatchObject({ tone: "success", title: expect.stringContaining("Chave de produção detectada") });
  });

  it("keeps an unchanged mode calm", () => {
    expect(describeModeChange("test", "test")!.title).toContain("continua em modo de teste");
    expect(describeModeChange("live", "live")!.title).toContain("continua em produção");
    expect(describeModeChange("live", "live")!.tone).toBe("success");
  });

  it("does not assume a switch when the previous mode could not be read", () => {
    const live = describeModeChange(undefined, "live")!;
    expect(live.tone).toBe("success");
    expect(live.text).toContain("Se a loja estava em modo de teste");
    expect(describeModeChange(undefined, "test")!.text).toContain("Se a loja estava em produção");
  });

  it("says nothing when the API did not report a mode", () => {
    expect(describeModeChange("test", null)).toBeNull();
    expect(describeModeChange("live", undefined)).toBeNull();
  });
});

describe("storeTestWarning", () => {
  const base = { paymentsMode: "test", status: "active", hasActiveCustomDomain: false, publicAddressConfigured: false } as const;

  it("is silent for live stores and stores without credentials", () => {
    expect(storeTestWarning({ ...base, paymentsMode: "live", hasActiveCustomDomain: true })).toBe("none");
    expect(storeTestWarning({ ...base, paymentsMode: "none", publicAddressConfigured: true })).toBe("none");
  });

  it("shows the plain test badge while nobody can reach the store", () => {
    expect(storeTestWarning(base)).toBe("test");
    expect(storeTestWarning({ ...base, status: "suspended", hasActiveCustomDomain: true })).toBe("test");
  });

  it("goes strong for an active test store with an active custom domain or a shareable platform address", () => {
    expect(storeTestWarning({ ...base, hasActiveCustomDomain: true })).toBe("strong");
    expect(storeTestWarning({ ...base, publicAddressConfigured: true })).toBe("strong");
    expect(STRONG_TEST_WARNING).toBe("Esta loja ainda usa chave de teste: compras reais não serão cobradas");
  });
});

describe("parseTestFilter / testFilterQuery", () => {
  it("accepts all/exclude/only and treats everything else as all", () => {
    expect(parseTestFilter("only")).toBe("only");
    expect(parseTestFilter("exclude")).toBe("exclude");
    expect(parseTestFilter("all")).toBe("all");
    expect(parseTestFilter(undefined)).toBe("all");
    expect(parseTestFilter("")).toBe("all");
    expect(parseTestFilter("bogus")).toBe("all");
    expect(parseTestFilter("ONLY")).toBe("all");
    expect(parseTestFilter([" only ", "exclude"])).toBe("only");
  });

  it("leaves the API default (all) out of the query", () => {
    expect(testFilterQuery("all")).toBeUndefined();
    expect(testFilterQuery("only")).toBe("only");
    expect(testFilterQuery("exclude")).toBe("exclude");
  });
});

describe("refundCopy", () => {
  it("sends a test refund to the sandbox and drops the 'real money' wording", () => {
    const test = refundCopy(true);
    expect(test.formNote).toContain("sandbox");
    expect(test.confirmTitle).toContain("sandbox");
    expect(test.confirmText).not.toContain("meio de pagamento do comprador");
  });

  it("keeps the production wording for live orders", () => {
    const live = refundCopy(false);
    expect(live.formNote).toBeNull();
    expect(live.confirmTitle).toBe("Esta ação é irreversível");
    expect(live.confirmText).toContain("conta Pagar.me da loja");
  });
});

describe("test order counts", () => {
  it("pluralizes in pt-BR", () => {
    expect(testOrdersLabel(1)).toBe("1 pedido de teste");
    expect(testOrdersLabel(0)).toBe("0 pedidos de teste");
    expect(testOrdersNote(1)).toBe("1 pedido de teste não incluído");
    expect(testOrdersNote(12)).toBe("12 pedidos de teste não incluídos");
  });
});

describe("credentials audit entry", () => {
  it("shows the key mode before -> after with its own field label", () => {
    expect(actionLabel("gateway_credentials.saved")).toBe("Credenciais do Pagar.me salvas");
    expect(fieldLabel("mode")).toBe("Modo da chave");
    const summary = changeSummary({ mode: { before: "test", after: "live" } }, "gateway_credentials");
    expect(summary.rows).toEqual([expect.objectContaining({ label: "Modo da chave", before: "Teste (sandbox)", after: "Produção", hasBefore: true, hasAfter: true })]);
    expect(summary.showBefore && summary.showAfter).toBe(true);
  });

  it("handles the first save (no before) and an unexpected mode value", () => {
    expect(changeSummary({ mode: { before: null, after: "test" } }, "gateway_credentials").rows[0]).toMatchObject({ before: "—", after: "Teste (sandbox)" });
    expect(changeSummary({ mode: { after: "weird" } }, "gateway_credentials").rows[0]).toMatchObject({ after: "weird" });
  });
});
