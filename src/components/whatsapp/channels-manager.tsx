"use client";

import { useState } from "react";
import { Pencil, Plus, QrCode, Trash2 } from "lucide-react";
import { createChannelAction, deleteChannelAction, updateChannelAction, type PairingData } from "@/app/(dashboard)/channels/actions";
import { FormError } from "@/components/forms/form-error";
import { usePendingReport } from "@/components/forms/use-pending-report";
import { PairingDialog } from "@/components/whatsapp/pairing-dialog";
import { Alert } from "@/components/ui/alert";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog, Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { useRunAction } from "@/hooks/use-run-action";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import type { Channel, ChannelIntegration } from "@/lib/api/types";
import { formatPhone, INTEGRATION_LABEL } from "@/lib/domain/assistant";
import { formatDateTime } from "@/lib/format/date";
import { createChannelSchema, updateChannelSchema } from "@/lib/schemas/assistant";
import { MessageCircle } from "lucide-react";

export interface AgentOption {
  id: string;
  name: string;
  active: boolean;
}

export interface StoreOption {
  id: string;
  name: string;
}

function AgentSelect({ id, agents, defaultValue, error }: { id: string; agents: AgentOption[]; defaultValue?: string | null; error?: string }) {
  return (
    <Select {...fieldAria(id, { hint: true, error })} name="agentId" defaultValue={defaultValue ?? ""}>
      <option value="">Sem agente (só a equipe responde)</option>
      {agents.map((agent) => (
        <option key={agent.id} value={agent.id}>
          {agent.name}
          {agent.active ? "" : " (inativo)"}
        </option>
      ))}
    </Select>
  );
}

function CreateChannelForm({
  stores,
  agents,
  onCreated,
  onPendingChange,
}: {
  stores: StoreOption[];
  agents: AgentOption[];
  onCreated: (channel: Channel, pairing: PairingData) => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const [integration, setIntegration] = useState<ChannelIntegration>("baileys");
  const action = useFormAction(createChannelAction, {
    onSuccess: (result) => onCreated(result.channel, { qrSrc: result.qrSrc, pairingCode: result.pairingCode }),
  });
  usePendingReport(action.pending, onPendingChange);
  const form = useClientValidation(action, validateWith(createChannelSchema));
  const error = form.fieldError;

  return (
    <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate className="space-y-4">
      <FormField label="Nome do canal" htmlFor="channel-name" error={error("name")} hint="Só para você identificar, ex.: Atendimento Loja Centro." required>
        <Input {...fieldAria("channel-name", { hint: true, error: error("name") })} name="name" maxLength={100} required autoComplete="off" />
      </FormField>
      <FormField label="Loja" htmlFor="channel-store" error={error("storeId")} hint="O agente atende e vende com o catálogo desta loja." required>
        <Select {...fieldAria("channel-store", { hint: true, error: error("storeId") })} name="storeId" defaultValue={stores[0]?.id ?? ""} required>
          {stores.map((store) => (
            <option key={store.id} value={store.id}>
              {store.name}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="Tipo de conexão" htmlFor="channel-integration" error={error("integration")}>
        <Select {...fieldAria("channel-integration", { error: error("integration") })} name="integration" value={integration} onChange={(event) => setIntegration(event.target.value as ChannelIntegration)}>
          <option value="baileys">{INTEGRATION_LABEL.baileys}</option>
          <option value="cloud">{INTEGRATION_LABEL.cloud}</option>
        </Select>
      </FormField>
      {integration === "cloud" ? (
        <fieldset className="space-y-4 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-medium">Credenciais da API oficial (Meta)</legend>
          <FormField label="Token de acesso" htmlFor="channel-token" error={error("accessToken")} hint="Fica guardado no gateway e não é exibido novamente." required>
            <Input {...fieldAria("channel-token", { hint: true, error: error("accessToken") })} name="accessToken" type="password" autoComplete="new-password" spellCheck={false} />
          </FormField>
          <FormField label="Phone Number ID" htmlFor="channel-phone-id" error={error("phoneNumberId")} required>
            <Input {...fieldAria("channel-phone-id", { error: error("phoneNumberId") })} name="phoneNumberId" autoComplete="off" spellCheck={false} />
          </FormField>
          <FormField label="ID da conta business (opcional)" htmlFor="channel-business" error={error("businessId")}>
            <Input {...fieldAria("channel-business", { error: error("businessId") })} name="businessId" autoComplete="off" spellCheck={false} />
          </FormField>
        </fieldset>
      ) : null}
      <FormField label="Agente" htmlFor="channel-agent" error={error("agentId")} hint="Pode ser definido ou trocado depois.">
        <AgentSelect id="channel-agent" agents={agents} error={error("agentId")} />
      </FormField>
      <FormError state={action.state} />
      <div className="flex justify-end">
        <SubmitButton pending={action.pending} pendingLabel="Criando…">
          Criar canal
        </SubmitButton>
      </div>
    </form>
  );
}

function EditChannelForm({ channel, agents, onDone, onPendingChange }: { channel: Channel; agents: AgentOption[]; onDone: () => void; onPendingChange: (pending: boolean) => void }) {
  const action = useFormAction(updateChannelAction, { successMessage: "Canal atualizado.", onSuccess: onDone });
  usePendingReport(action.pending, onPendingChange);
  const form = useClientValidation(action, validateWith(updateChannelSchema));
  const error = form.fieldError;
  return (
    <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate className="space-y-4">
      <input type="hidden" name="channelId" value={channel.id} />
      <FormField label="Nome do canal" htmlFor="edit-name" error={error("name")} required>
        <Input {...fieldAria("edit-name", { error: error("name") })} name="name" defaultValue={channel.name} maxLength={100} required autoComplete="off" />
      </FormField>
      <FormField label="Agente" htmlFor="edit-agent" error={error("agentId")} hint="Sem agente, as mensagens recebidas ficam para a equipe responder.">
        <AgentSelect id="edit-agent" agents={agents} defaultValue={channel.agentId} error={error("agentId")} />
      </FormField>
      <FormError state={action.state} />
      <div className="flex justify-end">
        <SubmitButton pending={action.pending} pendingLabel="Salvando…">
          Salvar
        </SubmitButton>
      </div>
    </form>
  );
}

interface ChannelsManagerProps {
  channels: Channel[];
  stores: StoreOption[];
  agents: AgentOption[];
  canManage: boolean;
}

export function ChannelsManager({ channels, stores, agents, canManage }: ChannelsManagerProps) {
  const { run, pending } = useRunAction();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Channel | null>(null);
  const [deleting, setDeleting] = useState<Channel | null>(null);
  const [formPending, setFormPending] = useState(false);
  const [pairing, setPairing] = useState<{ channel: Channel; initial: PairingData | null } | null>(null);

  const storeName = (id: string) => stores.find((store) => store.id === id)?.name ?? "Loja removida";
  const agentOf = (channel: Channel) => agents.find((agent) => agent.id === channel.agentId);

  return (
    <div className="space-y-4">
      {canManage ? (
        <div className="flex justify-end">
          <Button onClick={() => setCreating(true)} disabled={stores.length === 0}>
            <Plus aria-hidden="true" />
            Novo canal
          </Button>
        </div>
      ) : null}
      {stores.length === 0 ? <Alert tone="info">Crie uma loja antes de conectar um canal de WhatsApp.</Alert> : null}

      {channels.length === 0 ? (
        <Card>
          <EmptyState
            icon={<MessageCircle aria-hidden="true" />}
            title="Nenhum canal conectado"
            description="Um canal é um número de WhatsApp ligado a uma loja. Conecte um para o agente atender seus clientes."
          />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {channels.map((channel) => {
            const agent = agentOf(channel);
            return (
              <li key={channel.id}>
                <Card className="h-full space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold">{channel.name}</h3>
                      <p className="text-xs text-muted-foreground">{INTEGRATION_LABEL[channel.integration]}</p>
                    </div>
                    <StatusBadge kind="channel" status={channel.status} />
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">Número</dt>
                    <dd>{channel.phoneNumber ? formatPhone(channel.phoneNumber) : <span className="text-muted-foreground">ainda não conectado</span>}</dd>
                    <dt className="text-muted-foreground">Loja</dt>
                    <dd>{storeName(channel.storeId)}</dd>
                    <dt className="text-muted-foreground">Agente</dt>
                    <dd>{agent ? agent.name : <Badge tone="warning">Sem agente</Badge>}</dd>
                    <dt className="text-muted-foreground">Criado em</dt>
                    <dd>{formatDateTime(channel.createdAt)}</dd>
                  </dl>
                  {canManage ? (
                    <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                      <Button size="sm" variant={channel.status === "connected" ? "outline" : "default"} onClick={() => setPairing({ channel, initial: null })}>
                        <QrCode aria-hidden="true" />
                        {channel.status === "connected" ? "Ver conexão" : "Conectar"}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setEditing(channel)}>
                        <Pencil aria-hidden="true" />
                        Editar
                      </Button>
                      <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleting(channel)}>
                        <Trash2 aria-hidden="true" />
                        Excluir
                      </Button>
                    </div>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={creating} onOpenChange={(open) => !formPending && setCreating(open)}>
        <DialogContent>
          <DialogHeader title="Novo canal de WhatsApp" description="Depois de criar, escaneie o QR code com o número que o agente vai usar." />
          {creating ? (
            <CreateChannelForm
              stores={stores}
              agents={agents}
              onPendingChange={setFormPending}
              onCreated={(channel, initial) => {
                setCreating(false);
                setPairing({ channel, initial: channel.integration === "baileys" ? initial : null });
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && !formPending && setEditing(null)}>
        <DialogContent>
          <DialogHeader title="Editar canal" />
          {editing ? <EditChannelForm key={editing.id} channel={editing} agents={agents} onPendingChange={setFormPending} onDone={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>

      <PairingDialog channel={pairing?.channel ?? null} initial={pairing?.initial ?? null} onClose={() => setPairing(null)} />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Excluir o canal ${deleting?.name ?? ""}?`}
        description="O número é desconectado e todas as conversas e mensagens deste canal são apagadas. Esta ação não pode ser desfeita."
        confirmLabel="Excluir canal"
        destructive
        pending={pending}
        onConfirm={() => deleting && run(() => deleteChannelAction(deleting.id), { onSuccess: () => setDeleting(null) })}
      />
    </div>
  );
}
