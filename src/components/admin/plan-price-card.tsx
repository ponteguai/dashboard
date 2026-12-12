"use client";

import { useState } from "react";
import { changePlanPriceAction } from "@/app/admin/plans/actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { MoneyInput } from "@/components/ui/money-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRunAction } from "@/hooks/use-run-action";
import type { AdminPlan, AdminPlanPriceChange } from "@/lib/api/types";
import { currentPriceOf } from "@/lib/domain/plans";
import { formatDate } from "@/lib/format/date";
import { formatBRL } from "@/lib/format/money";
import { monthlyPriceSchema } from "@/lib/schemas/admin-plans";

type PriceResult = Omit<AdminPlanPriceChange, "plan">;

/** Current price, price history and the "new price" form of a paid plan (never shown for the default plan). */
export function PlanPriceCard({ plan }: { plan: AdminPlan }) {
  const current = currentPriceOf(plan);
  const archived = plan.status === "archived";
  const { run, pending } = useRunAction();
  const [cents, setCents] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<PriceResult | null>(null);
  // Remounts the input after a change so it starts blank again
  const [inputKey, setInputKey] = useState(0);

  function review(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = monthlyPriceSchema.safeParse(cents);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Preço mensal inválido.");
    if (parsed.data === current?.amountCents) return setError("Esse já é o preço atual do plano.");
    setError(null);
    setConfirming(true);
  }

  function submit() {
    if (cents === null) return;
    run(() => changePlanPriceAction(plan.id, cents), {
      onSuccess: ({ subscribersOnRetiredPrices, portalSync }) => {
        setResult({ subscribersOnRetiredPrices, portalSync });
        setConfirming(false);
        setCents(null);
        setInputKey((key) => key + 1);
      },
    });
  }

  return (
    <Card>
      <CardHeader className="sm:flex-col sm:items-start">
        <CardTitle>Preço mensal</CardTitle>
        <CardDescription>
          Atual: <strong className="text-foreground">{current ? formatBRL(current.amountCents) : "sem preço"}</strong>. Um preço novo cria um novo preço no Stripe: os assinantes
          atuais continuam pagando o preço que têm e as novas assinaturas usam o novo.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {result ? (
          <Alert tone="success" title="Preço alterado">
            <p>
              {result.subscribersOnRetiredPrices === 0
                ? "Nenhum assinante ficou em um preço antigo."
                : `${result.subscribersOnRetiredPrices} ${result.subscribersOnRetiredPrices === 1 ? "assinante continua" : "assinantes continuam"} em preços antigos (mantêm o valor que já pagavam).`}
            </p>
          </Alert>
        ) : null}
        {result?.portalSync === "manual" ? (
          <Alert tone="warning" title="Atualize o portal do cliente no Stripe">
            Não foi possível incluir o novo preço no portal do cliente automaticamente. No painel do Stripe, abra Billing › Customer portal › Subscriptions e adicione o novo preço em
            “Customers can switch plans”, senão as empresas não conseguem trocar para ele pelo portal.
          </Alert>
        ) : null}

        {plan.prices.length > 0 ? (
          <Table>
            <caption className="sr-only">Histórico de preços</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Preço</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Desde</TableHead>
                <TableHead className="text-right">Assinantes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {plan.prices.map((price) => (
                <TableRow key={price.id}>
                  <TableCell>
                    <span className="font-medium">{formatBRL(price.amountCents)}</span>
                    <code className="block text-xs text-muted-foreground">{price.stripePriceId}</code>
                  </TableCell>
                  <TableCell>{price.status === "current" ? <Badge tone="success">Atual</Badge> : <Badge>Antigo</Badge>}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(price.createdAt)}</TableCell>
                  <TableCell className="text-right tabular-nums">{price.subscribers}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}

        {archived ? (
          <p className="text-sm text-muted-foreground">Reative o plano para mudar o preço.</p>
        ) : (
          <form onSubmit={review} noValidate className="space-y-3">
            <FormField label="Novo preço" htmlFor="plan-new-price" error={error ?? undefined} hint="Mínimo R$ 1,00." className="max-w-xs">
              <MoneyInput
                key={inputKey}
                {...fieldAria("plan-new-price", { hint: true, error: error ?? undefined })}
                name="monthlyPriceCents"
                onCentsChange={(value) => {
                  setCents(value);
                  setError(null);
                }}
                disabled={pending}
              />
            </FormField>
            <Button type="submit" variant="outline" disabled={pending}>
              Alterar preço
            </Button>
          </form>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Mudar o preço para ${cents === null ? "" : formatBRL(cents)}?`}
        description={
          <>
            Um novo preço será criado no Stripe e passa a valer para as novas assinaturas. Os assinantes atuais
            {plan.subscribers ? ` (${plan.subscribers})` : ""} continuam pagando o preço que têm hoje; o preço atual ({current ? formatBRL(current.amountCents) : "nenhum"}) é aposentado.
          </>
        }
        confirmLabel="Criar novo preço"
        pending={pending}
        onConfirm={submit}
      />
    </Card>
  );
}
