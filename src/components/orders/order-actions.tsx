"use client";

import { useState } from "react";
import { Ban, CheckCircle2 } from "lucide-react";
import { cancelOrderAction, markOrderPaidAction } from "@/app/(dashboard)/orders/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useRunAction } from "@/hooks/use-run-action";

interface OrderActionsProps {
  orderId: string;
  reference: string;
  canMarkPaid: boolean;
  canCancel: boolean;
}

export function OrderActions({ orderId, reference, canMarkPaid, canCancel }: OrderActionsProps) {
  const { run, pending } = useRunAction();
  const [confirm, setConfirm] = useState<"paid" | "cancel" | null>(null);

  if (!canMarkPaid && !canCancel) return null;

  return (
    <>
      {canMarkPaid ? (
        <Button variant="outline" onClick={() => setConfirm("paid")} disabled={pending}>
          <CheckCircle2 aria-hidden="true" />
          Marcar como pago
        </Button>
      ) : null}
      {canCancel ? (
        <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setConfirm("cancel")} disabled={pending}>
          <Ban aria-hidden="true" />
          Cancelar pedido
        </Button>
      ) : null}

      <ConfirmDialog
        open={confirm === "paid"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Marcar o pedido #${reference} como pago?`}
        description="Use quando o pagamento foi recebido fora do link de pagamento (Pix direto, dinheiro, transferência). Depois disso é possível criar envios."
        confirmLabel="Marcar como pago"
        pending={pending}
        onConfirm={() => run(() => markOrderPaidAction(orderId), { onSuccess: () => setConfirm(null) })}
      />
      <ConfirmDialog
        open={confirm === "cancel"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Cancelar o pedido #${reference}?`}
        description="O pedido será cancelado e os envios pendentes também. Esta ação não pode ser desfeita."
        confirmLabel="Cancelar pedido"
        cancelLabel="Manter pedido"
        destructive
        pending={pending}
        onConfirm={() => run(() => cancelOrderAction(orderId), { onSuccess: () => setConfirm(null) })}
      />
    </>
  );
}
