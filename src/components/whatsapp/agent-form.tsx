"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { createAgentAction, deleteAgentAction, updateAgentAction } from "@/app/(dashboard)/agents/actions";
import { FormError } from "@/components/forms/form-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Checkbox, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { useRunAction } from "@/hooks/use-run-action";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import type { Agent, AgentTool, Channel } from "@/lib/api/types";
import { AGENT_TOOLS } from "@/lib/api/types";
import { AGENT_NAME_MAX, AGENT_PROMPT_MAX, DEFAULT_TEMPERATURE, normalizeTools, temperatureLabel, TOOL_INFO } from "@/lib/domain/assistant";
import { createAgentSchema, updateAgentSchema } from "@/lib/schemas/assistant";
import { cn } from "@/lib/utils";

interface AgentFormProps {
  agent?: Agent;
  /** Channels that currently use this agent (edit only). */
  channels?: Array<Pick<Channel, "id" | "name" | "status">>;
  readOnly?: boolean;
}

export function AgentForm({ agent, channels = [], readOnly = false }: AgentFormProps) {
  const editing = Boolean(agent);
  const action = useFormAction(editing ? updateAgentAction : createAgentAction, { successMessage: editing ? "Agente salvo." : undefined });
  const form = useClientValidation(action, validateWith(editing ? updateAgentSchema : createAgentSchema));
  const { run, pending: deleting } = useRunAction();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [prompt, setPrompt] = useState(agent?.systemPrompt ?? "");
  const [temperature, setTemperature] = useState(agent?.temperature ?? DEFAULT_TEMPERATURE);
  const [tools, setTools] = useState<AgentTool[]>(agent?.enabledTools ?? [...AGENT_TOOLS]);
  const error = form.fieldError;
  const promptLeft = AGENT_PROMPT_MAX - prompt.length;

  const toggleTool = (tool: AgentTool, checked: boolean) => setTools((current) => normalizeTools(checked ? [...current, tool] : current.filter((entry) => entry !== tool)));

  return (
    <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate>
      <fieldset disabled={readOnly || action.pending} className="min-w-0 space-y-6">
        {agent ? <input type="hidden" name="agentId" value={agent.id} /> : null}
        <input type="hidden" name="enabledTools" value={JSON.stringify(tools)} />

        <Card>
          <CardHeader>
            <CardTitle>{editing ? "Dados do agente" : "Novo agente"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField label="Nome" htmlFor="agent-name" error={error("name")} hint="O agente se apresenta com este nome aos clientes." required>
              <Input {...fieldAria("agent-name", { hint: true, error: error("name") })} name="name" defaultValue={agent?.name} maxLength={AGENT_NAME_MAX} required autoComplete="off" />
            </FormField>

            <FormField
              label="Instruções (prompt)"
              htmlFor="agent-prompt"
              error={error("systemPrompt")}
              hint="Tom de voz, políticas da loja, perguntas frequentes, prazos. As regras da plataforma vêm antes e não podem ser alteradas por este texto."
            >
              <Textarea
                {...fieldAria("agent-prompt", { hint: true, error: error("systemPrompt") })}
                name="systemPrompt"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={12}
                maxLength={AGENT_PROMPT_MAX}
                className="font-mono text-[0.8125rem] leading-relaxed"
              />
              <p className={cn("text-right text-xs tabular-nums", promptLeft < 200 ? "text-warning" : "text-muted-foreground")} aria-live="polite">
                {prompt.length.toLocaleString("pt-BR")} / {AGENT_PROMPT_MAX.toLocaleString("pt-BR")} caracteres
              </p>
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Modelo (opcional)" htmlFor="agent-model" error={error("model")} hint="Vazio usa o modelo padrão da plataforma. Ex.: openai/gpt-4o-mini">
                <Input {...fieldAria("agent-model", { hint: true, error: error("model") })} name="model" defaultValue={agent?.model ?? ""} maxLength={100} autoCapitalize="none" spellCheck={false} />
              </FormField>
              <FormField label={`Temperatura: ${temperature.toLocaleString("pt-BR")} · ${temperatureLabel(temperature)}`} htmlFor="agent-temperature" error={error("temperature")} hint="0 = respostas mais previsíveis; 1 = mais variadas. Para vendas, valores baixos costumam ser melhores.">
                <input
                  {...fieldAria("agent-temperature", { hint: true, error: error("temperature") })}
                  name="temperature"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={temperature}
                  onChange={(event) => setTemperature(Number(event.target.value))}
                  className="h-10 w-full accent-primary"
                />
              </FormField>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-border p-3">
              <Checkbox name="active" defaultChecked={agent?.active ?? true} className="mt-0.5" />
              <span className="text-sm">
                <span className="block font-medium">Agente ativo</span>
                <span className="text-muted-foreground">Inativo, ele não responde: as conversas ficam esperando a equipe.</span>
              </span>
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="sm:flex-col sm:items-start">
            <CardTitle>Ferramentas</CardTitle>
            <CardDescription>O que o agente pode fazer. Ele só informa preços, prazos e pedidos que vieram dessas ferramentas.</CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset className="space-y-2">
              <legend className="sr-only">Ferramentas habilitadas</legend>
              {AGENT_TOOLS.map((tool) => (
                <label key={tool} className="flex items-start gap-3 rounded-lg border border-border p-3 hover:bg-secondary/40">
                  <Checkbox checked={tools.includes(tool)} onChange={(event) => toggleTool(tool, event.target.checked)} className="mt-0.5" />
                  <span className="text-sm">
                    <span className="block font-medium">
                      {TOOL_INFO[tool].label} <code className="ml-1 text-xs font-normal text-muted-foreground">{tool}</code>
                    </span>
                    <span className="text-muted-foreground">{TOOL_INFO[tool].description}</span>
                  </span>
                </label>
              ))}
              {error("enabledTools") ? <p role="alert" className="text-xs font-medium text-destructive">{error("enabledTools")}</p> : null}
              {tools.length === 0 ? <p className="text-xs text-warning">Sem ferramentas o agente só conversa: não consulta catálogo nem cria pedidos.</p> : null}
            </fieldset>
          </CardContent>
        </Card>

        {editing ? (
          <Card>
            <CardHeader className="sm:flex-col sm:items-start">
              <CardTitle>Canais que usam este agente</CardTitle>
              <CardDescription>O agente é atribuído em cada canal (cada canal pertence a uma loja). Para trocar, edite o canal.</CardDescription>
            </CardHeader>
            <CardContent>
              {channels.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum canal usa este agente ainda.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {channels.map((channel) => (
                    <li key={channel.id}>
                      <Badge tone={channel.status === "connected" ? "success" : "neutral"}>{channel.name}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}

        <FormError state={action.state} />
        {!readOnly ? (
          <Card>
            <CardFooter className="justify-between">
              {agent ? (
                <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)} disabled={deleting}>
                  <Trash2 aria-hidden="true" />
                  Excluir agente
                </Button>
              ) : (
                <span />
              )}
              <SubmitButton pending={action.pending} pendingLabel="Salvando…">
                {editing ? "Salvar alterações" : "Criar agente"}
              </SubmitButton>
            </CardFooter>
          </Card>
        ) : null}
      </fieldset>

      {agent ? (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={`Excluir o agente ${agent.name}?`}
          description={
            channels.length > 0
              ? `Os ${channels.length} canal(is) que usam este agente deixam de ter agente: as mensagens recebidas passam a esperar a equipe.`
              : "Esta ação não pode ser desfeita."
          }
          confirmLabel="Excluir agente"
          destructive
          pending={deleting}
          onConfirm={() => run(() => deleteAgentAction(agent.id))}
        />
      ) : null}
    </form>
  );
}
