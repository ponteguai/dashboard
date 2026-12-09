import { describe, expect, it } from "vitest";
import { ApiError, apiFieldErrors, CONFLICT_MESSAGES, friendlyError, translateApiMessage } from "./errors";

const make = (status: number, code: string, message: string) => new ApiError(status, code, message);

describe("refund errors", () => {
  it("says what refund_not_supported means and how to proceed (manual refund)", () => {
    const message = friendlyError(make(422, "refund_not_supported", "boleto cannot be refunded")).message;
    expect(message).toMatch(/reembolso manual/);
    expect(message).toMatch(/boleto/);
  });

  it("explains an over-refund with the amount still available in BRL", () => {
    const message = translateApiMessage("the amount is more than what is still refundable on this order (7000 centavos)");
    expect(message).toMatch(/^O valor é maior do que ainda pode ser reembolsado \(R\$\s*70,00\)\.$/);
  });

  it("maps the other refund rules", () => {
    expect(translateApiMessage("only paid orders can be refunded")).toBe("Só pedidos pagos podem ser reembolsados.");
    expect(translateApiMessage("nothing is left to refund on this order")).toBe("Não há mais valor a reembolsar neste pedido.");
    expect(translateApiMessage("this Idempotency-Key was already used for a different refund: use a new key for a new refund")).toMatch(/Feche o diálogo/);
    expect(translateApiMessage("configure the Pagar.me credentials of this store first")).toMatch(/aba Pagamentos/);
    expect(translateApiMessage("this order was not paid through the payment gateway: record the refund as manual")).toMatch(/reembolso manual/);
  });

  it("a refund key clash gets the dialog's own text through the action's conflict context (the global text stays neutral)", () => {
    const clash = make(409, "conflict", "this Idempotency-Key was already used for a different refund");
    expect(friendlyError(clash).message).toBe("Já existe um registro com esses dados.");
    expect(friendlyError(clash, { conflict: "Tentativa já usada." }).message).toBe("Tentativa já usada.");
    expect(friendlyError(make(409, "conflict", "x"), { conflict: CONFLICT_MESSAGES.storeSlug }).message).toMatch(/endereço da loja/);
  });
});

describe("suspension errors", () => {
  it("tenant_suspended is its own message, and keeps the API detail only when it adds something", () => {
    const suspended = friendlyError(make(403, "tenant_suspended", "This account is suspended. Contact support."));
    expect(suspended.message).toMatch(/suspensa/);
    expect(friendlyError(make(403, "forbidden", "no")).message).not.toMatch(/suspensa/);
    expect(translateApiMessage("tenant is already suspended")).toBe("Esta empresa já está suspensa.");
    expect(translateApiMessage("the tenant is not suspended")).toBe("Esta empresa não está suspensa.");
    expect(translateApiMessage("conversation already has a queued job")).toMatch(/na fila/);
  });
});

describe("carrier and timeline errors", () => {
  const MISMATCH = 'the tracking code does not look like a Jadlog code (e.g. 10000000000000); check it, or send "force": true to save it anyway';

  it("a tracking mismatch is a field error that names the carrier and shows an example", () => {
    const fields = apiFieldErrors(MISMATCH);
    expect(fields?.trackingCode).toBe('O código de rastreio não parece ser de Jadlog (exemplo: 10000000000000). Confira o código ou marque "Usar mesmo assim".');
    expect(apiFieldErrors("something else")).toBeUndefined();
  });

  it("works without an example", () => {
    expect(translateApiMessage("the tracking code does not look like a Loggi code; check it")).toMatch(/^O código de rastreio não parece ser de Loggi\. /);
  });

  it("maps an unknown carrier and a future event time (422 business rule) to a field error", () => {
    expect(translateApiMessage("carrierCode is not a known carrier")).toMatch(/Transportadora desconhecida/);
    expect(translateApiMessage("occurredAt cannot be in the future")).toBe("A data e hora do evento não pode estar no futuro.");
    expect(apiFieldErrors("occurredAt cannot be in the future")).toEqual({ occurredAt: "A data e hora do evento não pode estar no futuro." });
    expect(friendlyError(make(422, "business_rule_violation", "occurredAt cannot be in the future")).message).toBe("A data e hora do evento não pode estar no futuro.");
  });
});
