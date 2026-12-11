"use client";

import { useState } from "react";
import { Bot, CheckCheck, Loader2, UserRound } from "lucide-react";
import { setConversationStatusAction } from "@/app/(dashboard)/conversations/actions";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/hooks/use-run-action";
import type { ConversationStatus } from "@/lib/api/types";
import { conversationActions } from "@/lib/domain/assistant";

const ICONS: Record<ConversationStatus, React.ReactNode> = {
  ai: <Bot aria-hidden="true" />,
  human: <UserRound aria-hidden="true" />,
  closed: <CheckCheck aria-hidden="true" />,
};

/** Hand back to the agent, take over, or close. Each button explains itself through its title. */
export function ConversationActions({ conversationId, status, canWrite }: { conversationId: string; status: ConversationStatus; canWrite: boolean }) {
  const { run, pending } = useRunAction();
  const [target, setTarget] = useState<ConversationStatus | null>(null);
  if (!canWrite) return null;

  return (
    <>
      {conversationActions(status).map((action) => (
        <Button
          key={action.status}
          variant={action.status === "ai" ? "default" : "outline"}
          size="sm"
          disabled={pending}
          aria-busy={pending && target === action.status}
          title={action.description}
          onClick={() => {
            setTarget(action.status);
            run(() => setConversationStatusAction(conversationId, action.status));
          }}
        >
          {pending && target === action.status ? <Loader2 aria-hidden="true" className="animate-spin" /> : ICONS[action.status]}
          {action.label}
        </Button>
      ))}
    </>
  );
}
