"use client";

import { Check, Loader2, Pencil, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { DesignSuggestion } from "@/lib/api/types";
import { layoutSummary } from "@/lib/domain/theme";
import { withPreviewToken } from "@/lib/domain/urls";
import { PaletteSwatches } from "./theme-summary";
import { ScaledFrame } from "./storefront-preview";

interface SuggestionCardProps {
  index: number;
  suggestion: DesignSuggestion;
  /** Current preview token (re-issued when the first one expires). */
  token: string;
  expired: boolean;
  storefrontBase: string | null;
  applied: boolean;
  applying: boolean;
  /** Some suggestion is being applied: every card holds its actions so two designs are never saved at once. */
  busy: boolean;
  onApply: () => void;
  onAdjust: () => void;
  onDiscard: () => void;
}

/** One AI proposal: name, why, palette, key choices, a lazy live preview and the three actions. */
export function SuggestionCard({ index, suggestion, token, expired, storefrontBase, applied, applying, busy, onApply, onAdjust, onDiscard }: SuggestionCardProps) {
  const { theme } = suggestion;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="sm:flex-col sm:items-start">
        <div className="flex w-full items-center justify-between gap-2">
          <CardTitle>
            {index + 1}. {suggestion.name}
          </CardTitle>
          {applied ? (
            <Badge tone="success">
              <Check aria-hidden="true" className="size-3" /> Aplicado
            </Badge>
          ) : null}
        </div>
        {suggestion.rationale ? <p className="text-sm text-muted-foreground">{suggestion.rationale}</p> : null}
      </CardHeader>
      <CardContent className="flex-1 space-y-4">
        <PaletteSwatches palette={theme.palette} showHex />
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {layoutSummary(theme).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {storefrontBase && !expired ? (
          <ScaledFrame src={withPreviewToken(storefrontBase, token)} title={`Pré-visualização da sugestão ${index + 1}: ${suggestion.name}`} width={1280} height={800} maxHeight={260} />
        ) : (
          <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-input px-3 text-center text-xs text-muted-foreground">
            {expired ? "Pré-visualização expirada. Use “Atualizar pré-visualizações”." : "Defina NEXT_PUBLIC_STOREFRONT_URL para ver a loja real."}
          </div>
        )}
      </CardContent>
      <CardFooter className="justify-between">
        <Button variant="ghost" size="sm" onClick={onDiscard} disabled={busy}>
          <X aria-hidden="true" />
          Descartar
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onAdjust} disabled={busy}>
            <Pencil aria-hidden="true" />
            Ajustar manualmente
          </Button>
          <Button size="sm" onClick={onApply} disabled={busy || applied} aria-busy={applying}>
            {applying ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Check aria-hidden="true" />}
            {applying ? "Aplicando…" : applied ? "Aplicado" : "Aplicar este design"}
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
