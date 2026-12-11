"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { Button } from "./button";
import { toast } from "@/hooks/use-toast";

interface CopyButtonProps {
  value: string;
  label?: string;
  /** Accessible name; defaults to "Copiar". */
  ariaLabel?: string;
  size?: "sm" | "icon-sm";
}

export function CopyButton({ value, label, ariaLabel = "Copiar", size = "sm" }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const [copying, setCopying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    if (copying) return;
    setCopying(true);
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar", "Selecione o texto e copie manualmente.");
    } finally {
      setCopying(false);
    }
  }

  return (
    <Button type="button" variant="outline" size={label ? "sm" : size} onClick={copy} disabled={copying} aria-busy={copying} aria-label={label ? undefined : ariaLabel}>
      {copying ? <Loader2 aria-hidden="true" className="animate-spin" /> : copied ? <Check aria-hidden="true" className="text-success" /> : <Copy aria-hidden="true" />}
      {label ? (copied ? "Copiado!" : label) : null}
      <span className="sr-only" aria-live="polite">
        {copied ? "Copiado" : ""}
      </span>
    </Button>
  );
}
