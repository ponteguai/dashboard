import type { CredentialMode, PaymentsMode, StoreStatus } from "@/lib/api/types";
import type { Tone } from "./status";

// ---------------------------------------------------------------- mode badges

export interface ModeBadge {
  label: string;
  tone: Tone;
}

/** The Pagar.me key as the "Pagamentos" tab shows it. null (not configured, or an older API) = no badge. */
export function credentialModeBadge(mode: CredentialMode | null | undefined): ModeBadge | null {
  if (mode === "test") return { label: "Chave de teste (sandbox)", tone: "warning" };
  if (mode === "live") return { label: "Chave de produção", tone: "success" };
  return null;
}

/** The store's payments mode in lists and the back-office. */
export const PAYMENTS_MODE_META: Record<PaymentsMode, ModeBadge> = {
  test: { label: "Modo de teste", tone: "warning" },
  live: { label: "Produção", tone: "success" },
  none: { label: "Sem pagamento", tone: "neutral" },
};

export const TEST_ORDER_LABEL = "Teste";

// ---------------------------------------------------------------- explanation and warnings

/** What test mode means, in the words the "Pagamentos" tab uses. */
export const TEST_MODE_EXPLANATION = [
  "Os pagamentos não são reais: nenhuma cobrança de verdade é feita.",
  "Os pedidos feitos na loja ficam marcados como “Teste”.",
  "Eles NÃO entram no faturamento nem na base da taxa da plataforma.",
  "O comprador vê um aviso de modo de teste na loja.",
  "Os e-mails ao comprador continuam sendo enviados, com “[TESTE]” no início do assunto.",
] as const;

export const KEY_PREFIX_RULE = "A plataforma decide pelo começo da chave: chaves que começam com sk_test_ (minúsculas) são de teste (sandbox); qualquer outra é tratada como de produção.";

export const STRONG_TEST_WARNING = "Esta loja ainda usa chave de teste: compras reais não serão cobradas";

export interface StoreTestState {
  paymentsMode: PaymentsMode;
  status: StoreStatus;
  /** A verified custom domain points buyers at the store. */
  hasActiveCustomDomain: boolean;
  /** The platform address of the store is configured (NEXT_PUBLIC_STOREFRONT_URL), so the store can be shared. */
  publicAddressConfigured: boolean;
}

/**
 * `none`: nothing to show (live store, or no credentials yet). `test`: the persistent "Modo de teste" badge. `strong`: the
 * store is active in test mode AND buyers can reach it, so real purchases would not be charged.
 */
export function storeTestWarning(state: StoreTestState): "none" | "test" | "strong" {
  if (state.paymentsMode !== "test") return "none";
  return state.status === "active" && (state.hasActiveCustomDomain || state.publicAddressConfigured) ? "strong" : "test";
}

export interface ModeNotice {
  tone: "info" | "warning" | "success";
  title: string;
  text: string;
}

/**
 * What to tell the operator right after saving a key: the mode the platform detected and, when it changed, what that means.
 * `previous` is the mode before the save: null = no key before, undefined = could not be read (so a switch is not assumed).
 * A null `current` (an API without test mode) says nothing.
 */
export function describeModeChange(previous: CredentialMode | null | undefined, current: CredentialMode | null | undefined): ModeNotice | null {
  if (!current) return null;
  if (previous === "test" && current === "live") {
    return {
      tone: "warning",
      title: "Atenção: a loja saiu do modo de teste e agora usa a chave de produção",
      text: "A partir de agora os pedidos serão reais e cobrados de verdade. Os pedidos de teste feitos antes continuam marcados como teste e não entram no faturamento.",
    };
  }
  if (previous === "live" && current === "test") {
    return {
      tone: "warning",
      title: "Atenção: a loja passou da chave de produção para uma chave de teste",
      text: "Os pedidos novos serão de teste e não entram no faturamento. Compras feitas por clientes de verdade não serão cobradas enquanto esta chave estiver ativa. Os pedidos reais anteriores não mudam.",
    };
  }
  const unknownBefore = previous === undefined;
  if (current === "test") {
    return {
      tone: "info",
      title: previous === "test" ? "Chave de teste (sandbox) detectada: a loja continua em modo de teste" : "Chave de teste (sandbox) detectada: a loja está em modo de teste",
      text: `Os pagamentos não são reais e os pedidos novos ficam marcados como “Teste”: não entram no faturamento nem na taxa da plataforma.${unknownBefore ? " Se a loja estava em produção, os pedidos reais anteriores não mudam." : ""}`,
    };
  }
  return {
    tone: "success",
    title: previous === "live" ? "Chave de produção detectada: a loja continua em produção" : "Chave de produção detectada: a loja está em produção",
    text: `Os pedidos novos serão reais e entram no faturamento.${unknownBefore ? " Se a loja estava em modo de teste, os pedidos de teste anteriores continuam marcados como teste." : ""}`,
  };
}

// ---------------------------------------------------------------- orders

export const TEST_ORDER_BANNER = "Pedido de teste: pagamento sandbox, não entra no faturamento";

export const TEST_FILTERS = ["all", "exclude", "only"] as const;
export type TestFilter = (typeof TEST_FILTERS)[number];

export const TEST_FILTER_LABELS: Record<TestFilter, string> = {
  all: "Pedidos: todos",
  exclude: "Pedidos: só reais",
  only: "Pedidos: só de teste",
};

/** `?test=` of the orders list: anything but `exclude`/`only` (missing, empty, junk, repeated) means all. */
export function parseTestFilter(raw: string | string[] | undefined): TestFilter {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  return value === "exclude" || value === "only" ? value : "all";
}

/** The `test` query the API takes; `all` is its default and is left out. */
export const testFilterQuery = (filter: TestFilter): "exclude" | "only" | undefined => (filter === "all" ? undefined : filter);

export interface RefundTestCopy {
  /** Extra line in the first step of the refund dialog. */
  formNote: string | null;
  /** The confirmation alert of a gateway refund. */
  confirmTitle: string;
  confirmText: string;
}

/** A refund of a test order goes to the Pagar.me sandbox: no real money moves. */
export function refundCopy(isTest: boolean): RefundTestCopy {
  if (isTest) {
    return {
      formNote: "Pedido de teste: o reembolso vai para o sandbox do Pagar.me e nenhum dinheiro real é devolvido.",
      confirmTitle: "Reembolso de teste (sandbox)",
      confirmText: "Este pedido é de teste: o reembolso será executado no sandbox do Pagar.me e nenhum dinheiro real é movimentado. Ainda assim, não pode ser desfeito.",
    };
  }
  return {
    formNote: null,
    confirmTitle: "Esta ação é irreversível",
    confirmText: "O reembolso será executado na conta Pagar.me da loja e o dinheiro volta ao meio de pagamento do comprador. Cartões costumam confirmar na hora; Pix pode ficar em processamento até o Pagar.me confirmar.",
  };
}

/** "3 pedidos de teste" / "1 pedido de teste". */
export function testOrdersLabel(count: number): string {
  return `${count} ${count === 1 ? "pedido de teste" : "pedidos de teste"}`;
}

/** "3 pedidos de teste não incluídos" / "1 pedido de teste não incluído". */
export function testOrdersNote(count: number): string {
  return `${testOrdersLabel(count)} ${count === 1 ? "não incluído" : "não incluídos"}`;
}
