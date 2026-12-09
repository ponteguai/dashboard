import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ConversationActions } from "@/components/whatsapp/conversation-actions";
import { ConversationRefresh } from "@/components/whatsapp/conversation-refresh";
import { ReplyForm } from "@/components/whatsapp/reply-form";
import { ThreadScroller } from "@/components/whatsapp/thread-scroller";
import { channels, conversations } from "@/lib/api/assistant";
import { orNotFound } from "@/lib/api/load";
import type { ChatMessage } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";
import { contactLabel, formatPhone, SENDER_LABEL, whatsappLink } from "@/lib/domain/assistant";
import { formatDateTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Conversa" };

const BUBBLE: Record<ChatMessage["sender"], string> = {
  contact: "mr-auto bg-secondary text-foreground",
  agent: "ml-auto bg-primary-light text-primary-dark",
  staff: "ml-auto bg-primary text-primary-foreground",
};

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  const { conversation, messages } = await orNotFound(conversations.messages(tenantId, id, 100));
  const channel = (await channels.list(tenantId)).find((candidate) => candidate.id === conversation.channelId);
  const canWrite = session.can("conversations:write");
  const link = whatsappLink(conversation.contactPhone);
  const updatedAt = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date());

  return (
    <>
      <PageHeader
        title={contactLabel(conversation)}
        back={{ href: "/conversations", label: "Conversas" }}
        meta={<StatusBadge kind="conversation" status={conversation.status} />}
        description={`${formatPhone(conversation.contactPhone)} · ${channel ? channel.name : "Canal removido"} · iniciada em ${formatDateTime(conversation.createdAt)}`}
        actions={
          <>
            <ConversationActions conversationId={conversation.id} status={conversation.status} canWrite={canWrite} />
            {link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md border border-input px-3 text-xs font-medium hover:bg-secondary">
                Abrir no WhatsApp <ExternalLink aria-hidden="true" className="size-3.5" />
              </a>
            ) : null}
          </>
        }
      />

      <div className="space-y-4">
        <ConversationRefresh updatedAt={updatedAt} />
        {conversation.status === "human" ? <Alert tone="warning">Conversa com a equipe: o agente não responde até você devolver a conversa a ele.</Alert> : null}

        <Card>
          <CardHeader>
            <CardTitle>Mensagens</CardTitle>
            <span className="text-xs text-muted-foreground">Mostrando as últimas {messages.length}</span>
          </CardHeader>
          <CardContent className="p-0">
            <ThreadScroller watch={messages.length} className="space-y-3 p-4">
              {messages.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma mensagem registrada.</p> : null}
              {messages.map((message) => (
                <div key={message.id} className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm", BUBBLE[message.sender])}>
                  <p className="mb-0.5 text-[0.6875rem] font-semibold uppercase tracking-wide opacity-80">{SENDER_LABEL[message.sender]}</p>
                  <p className="whitespace-pre-wrap break-words">{message.body}</p>
                  <p className="mt-1 text-right text-[0.6875rem] opacity-70">{formatDateTime(message.createdAt)}</p>
                </div>
              ))}
            </ThreadScroller>
          </CardContent>
        </Card>

        {canWrite ? (
          <Card>
            <CardContent>
              <ReplyForm conversationId={conversation.id} status={conversation.status} />
            </CardContent>
          </Card>
        ) : (
          <Alert tone="info">Seu perfil só consulta conversas.</Alert>
        )}
        <p className="text-xs text-muted-foreground">
          O agente responde até 30 vezes por hora em cada conversa; depois disso a conversa passa para a equipe.{" "}
          <Link href="/agents" className="underline underline-offset-2">
            Ver agentes
          </Link>
        </p>
      </div>
    </>
  );
}
