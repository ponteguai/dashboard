"use client";

import { useLinkStatus } from "next/link";
import { Loader2 } from "lucide-react";

/** Spinner for the parent `<Link>` while its navigation is in flight (render it inside the link). */
export function LinkPending({ className }: { className?: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return <Loader2 role="status" aria-label="Carregando" className={className ?? "size-3.5 shrink-0 animate-spin"} />;
}
