"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/input";
import { CONVERSATION_REFRESH_MS } from "@/lib/domain/polling";

/**
 * Manual refresh plus an optional automatic refresh: at most every 20 s and only while the tab is visible
 * (a hidden tab skips the tick, and returning to it refreshes once).
 */
export function ConversationRefresh({ updatedAt }: { updatedAt: string }) {
  const router = useRouter();
  const [auto, setAuto] = useState(true);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!auto) return;
    const refresh = () => startTransition(() => router.refresh());
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, CONVERSATION_REFRESH_MS);
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [auto, router]);

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <Button variant="outline" size="sm" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
        <RefreshCw aria-hidden="true" className={pending ? "animate-spin" : undefined} />
        Atualizar
      </Button>
      <label className="flex items-center gap-2 text-muted-foreground">
        <Checkbox checked={auto} onChange={(event) => setAuto(event.target.checked)} />
        Atualizar sozinho a cada {CONVERSATION_REFRESH_MS / 1000} s
      </label>
      <span className="text-xs text-muted-foreground">Atualizado às {updatedAt}</span>
    </div>
  );
}
