"use client";

import { Send } from "lucide-react";
import { useState } from "react";
import { sendStaffMessageAction } from "@/app/(dashboard)/conversations/actions";
import { FormError } from "@/components/forms/form-error";
import { Alert } from "@/components/ui/alert";
import { fieldAria } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import type { ConversationStatus } from "@/lib/api/types";
import { STAFF_MESSAGE_MAX } from "@/lib/domain/assistant";
import { staffMessageSchema } from "@/lib/schemas/assistant";
import { cn } from "@/lib/utils";

/** Reply as a person. Sending takes the conversation over from the agent (the API sets it to `human`). */
export function ReplyForm({ conversationId, status }: { conversationId: string; status: ConversationStatus }) {
  const [text, setText] = useState("");
  const action = useFormAction(sendStaffMessageAction, { onSuccess: () => setText("") });
  const form = useClientValidation(action, validateWith(staffMessageSchema));
  const textError = form.fieldError("text");

  return (
    <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate className="space-y-3">
      <input type="hidden" name="conversationId" value={conversationId} />
      {status === "ai" ? (
        <Alert tone="info" title="O agente está atendendo esta conversa">
          Ao enviar uma mensagem sua, a conversa passa para a equipe e o agente para de responder. Use “Devolver ao agente” quando terminar.
        </Alert>
      ) : null}
      {status === "closed" ? <Alert tone="info">Esta conversa está encerrada. Enviar uma mensagem a reabre com a equipe.</Alert> : null}
      <div className="space-y-1.5">
        <label htmlFor="reply-text" className="text-sm font-medium">
          Sua resposta
        </label>
        <Textarea
          {...fieldAria("reply-text", { error: textError })}
          name="text"
          rows={3}
          value={text}
          maxLength={STAFF_MESSAGE_MAX}
          readOnly={action.pending}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === "Enter") event.currentTarget.form?.requestSubmit();
          }}
          placeholder="Escreva a mensagem que será enviada pelo WhatsApp…"
        />
        <div className="flex justify-between gap-2 text-xs">
          <span id="reply-text-error" role="alert" className="text-destructive">{textError}</span>
          <span className={cn("tabular-nums", text.length > STAFF_MESSAGE_MAX - 100 ? "text-warning" : "text-muted-foreground")}>
            {text.length} / {STAFF_MESSAGE_MAX} · Ctrl+Enter envia
          </span>
        </div>
      </div>
      <FormError state={action.state} />
      <div className="flex justify-end">
        <SubmitButton pending={action.pending} pendingLabel="Enviando…" disabled={text.trim() === ""}>
          <Send aria-hidden="true" />
          Enviar como equipe
        </SubmitButton>
      </div>
    </form>
  );
}
