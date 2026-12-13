"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Trash2 } from "lucide-react";
import { eraseCustomerAction } from "@/app/(dashboard)/customers/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { confirmationMatches } from "@/lib/domain/tenant-deletion";

interface CustomerPrivacyProps {
  customerId: string;
  customerName: string;
  /** Orders of this customer already known to be in progress (the API still checks: it refuses while any is). */
  openOrders?: number;
}

/**
 * "Privacidade (LGPD)": hands the data subject their data (JSON file) and erases the customer's personal data after
 * retyping the exact name. Only rendered for people with `privacy:manage`; the API enforces it and every rule again.
 */
export function CustomerPrivacy({ customerId, customerName, openOrders = 0 }: CustomerPrivacyProps) {
  const ids = useId();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [downloading, setDownloading] = useState(false);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);

  const matches = confirmationMatches(typed, customerName);
  const blocked = openOrders > 0;

  async function download() {
    setDownloading(true);
    try {
      const response = await fetch(`/customers/${customerId}/export`, { cache: "no-store" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
        toast.error(typeof body?.error === "string" ? body.error : "Não foi possível exportar. Tente novamente.");
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `dados-cliente-${customerId.slice(0, 8)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Exportação pronta: o download do arquivo começou.");
    } catch {
      toast.error("Não foi possível exportar. Verifique sua conexão e tente novamente.");
    } finally {
      setDownloading(false);
    }
  }

  function onOpenChange(next: boolean) {
    if (pending) return;
    if (next) {
      setTyped("");
      setError(null);
    }
    setOpen(next);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        const form = new FormData();
        form.set("customerId", customerId);
        form.set("confirmName", typed);
        const result = await eraseCustomerAction(null, form);
        if (result.ok) {
          toast.success(result.message ?? "Os dados pessoais do cliente foram removidos.");
          setOpen(false);
          router.refresh();
        } else {
          setError(result.fieldErrors?.confirmName ?? result.error);
        }
      } catch {
        setError("Ocorreu um erro inesperado. Tente novamente.");
      }
    });
  }

  return (
    <Card>
      <CardHeader className="sm:flex-col sm:items-start">
        <CardTitle>Privacidade (LGPD)</CardTitle>
        <CardDescription>Para atender a pedidos do titular dos dados: ver tudo o que a plataforma guarda sobre este cliente ou pedir que seus dados pessoais sejam removidos. As duas ações ficam registradas em Atividade.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <section className="space-y-2" aria-labelledby={`${ids}-export`}>
          <h3 id={`${ids}-export`} className="text-sm font-semibold">
            Exportar dados
          </h3>
          <p className="text-sm text-muted-foreground">
            Baixa um arquivo JSON com o cadastro do cliente, os pedidos (itens, envios, pagamentos e reembolsos), os pedidos avulsos e as conversas de WhatsApp com o número dele. O arquivo contém dados pessoais:
            guarde e envie com cuidado.
          </p>
          <Button variant="outline" size="sm" disabled={downloading} aria-busy={downloading} onClick={() => void download()}>
            {downloading ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}
            Exportar dados
          </Button>
        </section>

        <section className="space-y-3 border-t border-border pt-6" aria-labelledby={`${ids}-erase`}>
          <h3 id={`${ids}-erase`} className="text-sm font-semibold text-destructive">
            Excluir dados pessoais
          </h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Os pedidos e os pagamentos ficam, anonimizados, por obrigação fiscal.</li>
            <li>O nome, o telefone e o e-mail do cliente são removidos: o cadastro passa a se chamar “Cliente removido” e não pode mais ser editado.</li>
            <li>Nos pedidos, são removidos o endereço de entrega, as observações, o contato do envio e o link de acompanhamento.</li>
            <li>As conversas de WhatsApp com o número do cliente e os pedidos avulsos (sob consulta) têm os dados removidos.</li>
            <li>Não dá para desfazer.</li>
            <li>Dados em terceiros, como o Pagar.me e o próprio WhatsApp, não são afetados: quem precisar deve pedir a eles.</li>
          </ul>
          {blocked ? (
            <Alert tone="warning" title="Há pedidos em andamento">
              Este cliente tem {openOrders} {openOrders === 1 ? "pedido" : "pedidos"} aguardando pagamento, pago{openOrders === 1 ? "" : "s"} ou em envio. Conclua ou cancele {openOrders === 1 ? "esse pedido" : "esses pedidos"} antes de excluir os dados.
            </Alert>
          ) : null}
          <Button variant="destructive" size="sm" disabled={blocked} onClick={() => onOpenChange(true)}>
            <Trash2 aria-hidden="true" />
            Excluir dados pessoais
          </Button>
        </section>
      </CardContent>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader title={`Excluir os dados pessoais de ${customerName}`} description="Esta ação é irreversível." />
          <div className="space-y-4">
            <Alert tone="danger" title="Não há como desfazer">
              O nome, o telefone e o e-mail, o endereço e as observações dos pedidos, o contato e o link de acompanhamento dos envios, as conversas de WhatsApp e os pedidos avulsos deste cliente serão removidos. Os pedidos e os
              pagamentos ficam, sem identificar a pessoa.
            </Alert>
            <FormField label="Digite o nome do cliente para confirmar" htmlFor={`${ids}-confirm`} hint={`Exatamente: ${customerName}`} required>
              <Input
                {...fieldAria(`${ids}-confirm`, { hint: true })}
                value={typed}
                autoComplete="off"
                spellCheck={false}
                maxLength={200}
                onChange={(event) => setTyped(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && matches && !pending) submit();
                }}
              />
            </FormField>
            {error ? <Alert tone="danger">{error}</Alert> : null}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" disabled={pending} onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" size="sm" disabled={!matches || pending} aria-busy={pending} onClick={submit}>
                {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Trash2 aria-hidden="true" />}
                Excluir definitivamente
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
