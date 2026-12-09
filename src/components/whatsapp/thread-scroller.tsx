"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** Scrollable message area that jumps to the newest message on mount and whenever `watch` changes. */
export function ThreadScroller({ watch, children, className }: { watch: number; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [watch]);

  return (
    <div ref={ref} role="log" aria-label="Mensagens da conversa" aria-live="polite" tabIndex={0} className={cn("max-h-[60vh] min-h-48 overflow-y-auto", className)}>
      {children}
    </div>
  );
}
