import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PAYMENTS_MODE_META, STRONG_TEST_WARNING } from "@/lib/domain/test-mode";

/** The persistent "Modo de teste" pill of a store (header and list). Renders nothing for stores that are not in test mode. */
export function TestModeBadge({ paymentsMode }: { paymentsMode: "test" | "live" | "none" }) {
  if (paymentsMode !== "test") return null;
  const meta = PAYMENTS_MODE_META.test;
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

/**
 * Banner on the store page while it is in test mode. `strong`: the store is active and buyers can reach it, so a real
 * purchase would not be charged (the sandbox key never moves real money).
 */
export function StoreTestBanner({ level, paymentsHref }: { level: "test" | "strong"; paymentsHref?: string }) {
  const goToPayments = paymentsHref ? (
    <>
      {" "}
      Troque pela chave de produção na aba{" "}
      <Link href={paymentsHref} className="font-medium underline">
        Pagamentos
      </Link>
      .
    </>
  ) : null;

  if (level === "strong") {
    return (
      <Alert tone="warning" title={STRONG_TEST_WARNING} className="mb-6 border-amber-400">
        A loja está ativa e pode ser aberta por clientes de verdade, mas a chave de teste (sandbox) não cobra ninguém. Os pedidos ficam marcados como “Teste” e não entram no faturamento.
        {goToPayments}
      </Alert>
    );
  }
  return (
    <Alert tone="warning" title="Modo de teste" className="mb-6">
      Esta loja usa uma chave de teste (sandbox): os pagamentos não são reais, os pedidos ficam marcados como “Teste” e não entram no faturamento.
      {goToPayments}
    </Alert>
  );
}
