"use client";

import { useState } from "react";
import { updateStoreAction } from "@/app/(dashboard)/stores/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Switch } from "@/components/ui/switch";
import { useFormAction } from "@/hooks/use-form-action";
import type { Store } from "@/lib/api/types";
import type { PhoneSuggestion } from "@/lib/domain/assistant";
import type { UploadsConfig } from "@/lib/domain/uploads";
import { updateStoreSchema } from "@/lib/schemas/stores";
import { ColorField } from "./color-field";
import { LogoField } from "./logo-field";
import { SlugField } from "./slug-field";

const validate = validateWith(updateStoreSchema);

interface StoreSettingsFormProps {
  store: Store;
  readOnly: boolean;
  uploads: UploadsConfig;
  phoneSuggestions?: PhoneSuggestion[];
  /** False when the store has no connected WhatsApp channel: the WhatsApp notifications would not be sent. */
  hasConnectedChannel?: boolean;
}

export function StoreSettingsForm({ store, readOnly, uploads, phoneSuggestions = [], hasConnectedChannel = true }: StoreSettingsFormProps) {
  const action = useFormAction(updateStoreAction, { successMessage: "Configurações salvas." });
  const form = useClientValidation(action, validate);
  const [logoUploading, setLogoUploading] = useState(false);
  const [contactPhone, setContactPhone] = useState(store.contactPhone ?? "");
  const error = form.fieldError;
  const digits = (value: string) => value.replace(/\D/g, "");
  const offered = phoneSuggestions.filter((suggestion) => digits(suggestion.phone) !== digits(contactPhone));

  return (
    <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate className="space-y-6">
      <input type="hidden" name="storeId" value={store.id} />
      <fieldset disabled={readOnly || action.pending} className="min-w-0 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Identificação</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nome da loja" htmlFor="name" error={error("name")} required>
              <Input {...fieldAria("name", { error: error("name") })} name="name" defaultValue={store.name} maxLength={120} required />
            </FormField>
            <FormField label="Status" htmlFor="status" error={error("status")} hint="Lojas suspensas deixam de aparecer para os compradores.">
              <Select {...fieldAria("status", { hint: true, error: error("status") })} name="status" defaultValue={store.status}>
                <option value="active">Ativa</option>
                <option value="suspended">Suspensa</option>
              </Select>
            </FormField>
            <div className="space-y-2 sm:col-span-2">
              <SlugField defaultValue={store.slug} error={error("slug")} hint="Faz parte do endereço público da loja." />
              <Alert tone="warning">Ao trocar o slug, o endereço anterior continua reservado e os links antigos são redirecionados para o novo. Mesmo assim, atualize onde você divulgou o endereço.</Alert>
            </div>
            <FormField label="Descrição" htmlFor="description" error={error("description")} hint="Exibida na vitrine. Até 500 caracteres." className="sm:col-span-2">
              <Textarea {...fieldAria("description", { hint: true, error: error("description") })} name="description" defaultValue={store.description ?? ""} maxLength={500} />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Aparência e contato (públicos)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <p className="text-sm font-medium">Logo</p>
              <LogoField storeId={store.id} defaultUrl={store.logoUrl} error={error("logoUrl")} uploads={uploads} onUploadingChange={setLogoUploading} />
            </div>
            <FormField label="Cor principal" htmlFor="primaryColor" error={error("primaryColor")} hint="Formato #rrggbb.">
              <ColorField id="primaryColor" name="primaryColor" defaultValue={store.primaryColor} error={error("primaryColor")} />
            </FormField>
            <div className="hidden sm:block" />
            <FormField
              label="E-mail de contato"
              htmlFor="contactEmail"
              error={error("contactEmail")}
              hint="Público: aparece na loja e é usado como Reply-To dos e-mails de confirmação enviados aos compradores, para que as respostas cheguem até você."
            >
              <Input {...fieldAria("contactEmail", { hint: true, error: error("contactEmail") })} name="contactEmail" type="email" defaultValue={store.contactEmail ?? ""} maxLength={200} />
            </FormField>
            <FormField label="Telefone / WhatsApp de contato" htmlFor="contactPhone" error={error("contactPhone")} hint="Público: exibido aos compradores (por exemplo como link de WhatsApp).">
              <Input
                {...fieldAria("contactPhone", { hint: true, error: error("contactPhone") })}
                name="contactPhone"
                type="tel"
                value={contactPhone}
                onChange={(event) => setContactPhone(event.target.value)}
                maxLength={30}
              />
              {offered.length > 0 && !readOnly ? (
                <div role="group" aria-label="Números dos canais conectados" className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span aria-hidden="true" className="text-xs text-muted-foreground">
                    Canais conectados:
                  </span>
                  {offered.map((suggestion) => (
                    <button
                      key={suggestion.phone}
                      type="button"
                      onClick={() => setContactPhone(suggestion.phone)}
                      aria-label={`Usar o número ${suggestion.phone} (${suggestion.label})`}
                      title={suggestion.label}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 text-xs text-secondary-foreground hover:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    >
                      {suggestion.phone}
                      <span className="text-muted-foreground">· {suggestion.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notificações aos compradores</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <h3 className="text-sm font-semibold">Por e-mail</h3>
            <label className="flex items-start gap-3">
              <Switch name="notifyBuyersOnShipment" defaultChecked={store.notifyBuyersOnShipment !== false} aria-describedby="notify-hint" className="mt-0.5" />
              <span className="text-sm">
                <span className="block font-medium">Avisar o comprador por e-mail quando o envio mudar de status</span>
                <span id="notify-hint" className="text-muted-foreground">
                  Envia um e-mail quando um envio é postado (ou entra em trânsito), entregue ou tem problema na entrega. O e-mail sai em nome da loja e as respostas
                  chegam ao e-mail de contato. Pedidos de clientes sem e-mail não recebem aviso.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3">
              <Switch name="notifyBuyersOnRefund" defaultChecked={store.notifyBuyersOnRefund !== false} aria-describedby="notify-refund-hint" className="mt-0.5" />
              <span className="text-sm">
                <span className="block font-medium">Avisar o comprador por e-mail quando houver reembolso</span>
                <span id="notify-refund-hint" className="text-muted-foreground">
                  Envia um e-mail quando um reembolso do pedido é concluído (inclusive o registrado manualmente), uma vez por reembolso. Pedidos de clientes sem e-mail não recebem aviso.
                </span>
              </span>
            </label>
            <h3 className="border-t border-border pt-4 text-sm font-semibold">Por WhatsApp</h3>
            <p className="text-sm text-muted-foreground">Só é enviado quando o pedido tem telefone, uma vez por evento, pelo canal de WhatsApp conectado desta loja.</p>
            {!hasConnectedChannel ? (
              <Alert tone="warning">Esta loja ainda não tem um canal de WhatsApp conectado, então nenhuma mensagem será enviada. Conecte um em «Canais».</Alert>
            ) : null}
            <label className="flex items-start gap-3">
              <Switch name="notifyBuyersWhatsappOnOrder" defaultChecked={store.notifyBuyersWhatsappOnOrder === true} aria-describedby="notify-whatsapp-order-hint" className="mt-0.5" />
              <span className="text-sm">
                <span className="block font-medium">Avisar o comprador por WhatsApp quando o pedido for recebido</span>
                <span id="notify-whatsapp-order-hint" className="text-muted-foreground">
                  Envia uma mensagem com o resumo do pedido e, quando houver, o link de pagamento.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3">
              <Switch name="notifyBuyersWhatsappOnShipment" defaultChecked={store.notifyBuyersWhatsappOnShipment === true} aria-describedby="notify-whatsapp-shipment-hint" className="mt-0.5" />
              <span className="text-sm">
                <span className="block font-medium">Avisar o comprador por WhatsApp quando o envio mudar de status</span>
                <span id="notify-whatsapp-shipment-hint" className="text-muted-foreground">
                  Envia uma mensagem quando um envio é postado (ou entra em trânsito), entregue ou tem problema na entrega.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3">
              <Switch name="notifyBuyersWhatsappOnRefund" defaultChecked={store.notifyBuyersWhatsappOnRefund === true} aria-describedby="notify-whatsapp-refund-hint" className="mt-0.5" />
              <span className="text-sm">
                <span className="block font-medium">Avisar o comprador por WhatsApp quando houver reembolso</span>
                <span id="notify-whatsapp-refund-hint" className="text-muted-foreground">
                  Envia uma mensagem quando um reembolso do pedido é concluído (inclusive o registrado manualmente).
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3">
              <Switch name="notifyBuyersWhatsappOnUnpaid" defaultChecked={store.notifyBuyersWhatsappOnUnpaid === true} aria-describedby="notify-whatsapp-unpaid-hint" className="mt-0.5" />
              <span className="text-sm">
                <span className="block font-medium">Lembrar o comprador por WhatsApp quando o pedido não for pago</span>
                <span id="notify-whatsapp-unpaid-hint" className="text-muted-foreground">
                  Envia um lembrete com o link de pagamento cerca de 2 horas depois do pedido e outro após 1 dia, enquanto o link de pagamento valer. Só vale para pedidos com
                  telefone, em lojas com canal conectado; pedidos de teste e pedidos já pagos não recebem lembrete.
                </span>
              </span>
            </label>
            <h3 className="border-t border-border pt-4 text-sm font-semibold">Pedido de avaliação</h3>
            <p className="text-sm text-muted-foreground">
              Um dia depois da entrega o cliente recebe um link para avaliar o pedido (de 1 a 5 estrelas e um comentário) e, se não responder, um lembrete alguns dias depois. As respostas aparecem em Avaliações. Pedidos de
              teste não recebem o pedido.
            </p>
            <label className="flex items-start gap-3">
              <Switch name="notifyBuyersReviewEmail" defaultChecked={store.notifyBuyersReviewEmail !== false} aria-describedby="notify-review-email-hint" className="mt-0.5" />
              <span className="text-sm">
                <span className="block font-medium">Pedir a avaliação por e-mail</span>
                <span id="notify-review-email-hint" className="text-muted-foreground">
                  Só para pedidos de clientes com e-mail. O e-mail sai em nome da loja e as respostas chegam ao e-mail de contato.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3">
              <Switch name="notifyBuyersReviewWhatsapp" defaultChecked={store.notifyBuyersReviewWhatsapp === true} aria-describedby="notify-review-whatsapp-hint" className="mt-0.5" />
              <span className="text-sm">
                <span className="block font-medium">Pedir a avaliação por WhatsApp</span>
                <span id="notify-review-whatsapp-hint" className="text-muted-foreground">
                  Só para pedidos com telefone, em lojas com canal de WhatsApp conectado.
                </span>
              </span>
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Avisos à equipe</CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              label="Número para avisos da equipe (WhatsApp)"
              htmlFor="handoffAlertPhone"
              error={error("handoffAlertPhone")}
              hint="Recebe uma mensagem de WhatsApp, enviada pelo canal da loja, quando o agente passa uma conversa para uma pessoa, com o motivo e um resumo. Use um número diferente do próprio canal. É privado: nunca aparece para os compradores. Deixe em branco para não receber."
            >
              <Input
                {...fieldAria("handoffAlertPhone", { hint: true, error: error("handoffAlertPhone") })}
                name="handoffAlertPhone"
                type="tel"
                defaultValue={store.handoffAlertPhone ?? ""}
                maxLength={30}
              />
            </FormField>
          </CardContent>
        </Card>

        <FormError state={form.state} />
        {!readOnly ? (
          <div className="flex justify-end">
            <SubmitButton pending={action.pending} pendingLabel="Salvando…" disabled={logoUploading} title={logoUploading ? "Aguarde o envio do logo terminar." : undefined}>
              Salvar configurações
            </SubmitButton>
          </div>
        ) : null}
      </fieldset>
      {readOnly ? <CardFooter className="justify-start text-sm text-muted-foreground">Somente administradores podem alterar as configurações da loja.</CardFooter> : null}
    </form>
  );
}
