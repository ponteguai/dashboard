"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Sparkles } from "lucide-react";
import { refreshPreviewsAction, saveThemeAction, type SuggestionsResult } from "@/app/(dashboard)/stores/theme-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { useNow } from "@/hooks/use-now";
import type { DesignSuggestion, StoreTheme } from "@/lib/api/types";
import { defaultTheme, isPreviewExpired, minutesLeft } from "@/lib/domain/theme";
import { AiStudioForm } from "./ai-studio-form";
import { SuggestionCard } from "./suggestion-card";
import { ThemeEditor } from "./theme-editor";

interface DesignStudioProps {
  storeId: string;
  aiEnabled: boolean;
  savedTheme: StoreTheme | null;
  /** The store's brand color, used as the starting point of a brand-new design. */
  brandColor: string | null;
  storefrontBase: string | null;
}

interface Item {
  suggestion: DesignSuggestion;
  token: string;
}

/** AI studio (describe -> suggestions -> preview -> apply) and the manual editor, sharing one place for the design being worked on. */
export function DesignStudio({ storeId, aiEnabled, savedTheme, brandColor, storefrontBase }: DesignStudioProps) {
  const router = useRouter();
  const now = useNow();
  const editorAnchor = useRef<HTMLDivElement>(null);
  const [results, setResults] = useState<{ items: Item[]; expiresAt: string; notes: string[] } | null>(null);
  const [seed, setSeed] = useState<{ theme: StoreTheme; key: number }>(() => ({ theme: savedTheme ?? defaultTheme(brandColor), key: 0 }));
  const [applying, setApplying] = useState<number | null>(null);
  const [applied, setApplied] = useState<number | null>(null);
  const [refreshing, startRefreshing] = useTransition();
  const [, startApplying] = useTransition();

  const expired = results ? isPreviewExpired(results.expiresAt, now) : false;

  const onResult = (result: SuggestionsResult) => {
    setResults({ items: result.suggestions.map((suggestion) => ({ suggestion, token: suggestion.previewToken })), expiresAt: result.expiresAt, notes: result.notes });
    setApplied(null);
  };

  function refreshPreviews() {
    if (!results || refreshing) return;
    startRefreshing(async () => {
      try {
        const result = await refreshPreviewsAction(storeId, results.items.map((item) => item.suggestion.theme));
        if (!result.ok) {
          toast.error(result.error, result.detail);
          return;
        }
        setResults((current) =>
          current
            ? { ...current, items: current.items.map((item, index) => ({ ...item, token: result.previews[index]?.token ?? item.token })), expiresAt: result.previews[0]?.expiresAt ?? current.expiresAt }
            : current,
        );
        toast.success("Pré-visualizações atualizadas.");
      } catch {
        toast.error("Não foi possível atualizar as pré-visualizações.");
      }
    });
  }

  function apply(index: number) {
    const item = results?.items[index];
    if (!item || applying !== null) return;
    setApplying(index);
    startApplying(async () => {
      try {
        const result = await saveThemeAction(storeId, item.suggestion.theme);
        if (result.ok) {
          toast.success(result.message ?? "Design aplicado à loja.");
          setApplied(index);
          setSeed((current) => ({ theme: item.suggestion.theme, key: current.key + 1 }));
          router.refresh();
        } else {
          toast.error(result.error, result.detail);
        }
      } catch {
        toast.error("Não foi possível aplicar o design. Tente novamente.");
      } finally {
        setApplying(null);
      }
    });
  }

  function adjust(index: number) {
    const item = results?.items[index];
    if (!item) return;
    setSeed((current) => ({ theme: item.suggestion.theme, key: current.key + 1 }));
    editorAnchor.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    toast.success("Design carregado no editor manual.");
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="sm:flex-col sm:items-start">
          <CardTitle className="flex items-center gap-2">
            <Sparkles aria-hidden="true" className="size-4 text-primary" />
            Estúdio de IA
          </CardTitle>
          <CardDescription>Descreva a loja, envie imagens ou um site de referência e receba até 3 propostas de design para ver na loja de verdade.</CardDescription>
        </CardHeader>
        <CardContent>
          {aiEnabled ? (
            <AiStudioForm storeId={storeId} onResult={onResult} />
          ) : (
            <Alert tone="info" title="A IA de design não está disponível">
              O administrador da plataforma precisa configurar a chave de IA. Enquanto isso, você pode montar o design à mão no editor abaixo.
            </Alert>
          )}
        </CardContent>
      </Card>

      {results ? (
        <section aria-labelledby="sugestoes" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="sugestoes" className="text-lg font-semibold">
                Sugestões da IA
              </h2>
              <p className="text-sm text-muted-foreground">
                {results.items.length === 0
                  ? "Todas as sugestões foram descartadas."
                  : expired
                    ? "As pré-visualizações expiraram."
                    : `As pré-visualizações valem por mais ${minutesLeft(results.expiresAt, now)} min. Nada foi salvo ainda.`}
              </p>
            </div>
            {results.items.length > 0 ? (
              <Button variant={expired ? "default" : "outline"} size="sm" disabled={refreshing} onClick={refreshPreviews}>
                <RefreshCw aria-hidden="true" className={refreshing ? "animate-spin" : undefined} />
                Atualizar pré-visualizações
              </Button>
            ) : null}
          </div>

          {results.notes.length > 0 ? (
            <Alert tone="info" title="Sobre a leitura da referência">
              <ul className="list-disc space-y-0.5 pl-4">
                {results.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </Alert>
          ) : null}

          <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {results.items.map((item, index) => (
              <li key={item.suggestion.previewToken}>
                <SuggestionCard
                  index={index}
                  suggestion={item.suggestion}
                  token={item.token}
                  expired={expired}
                  storefrontBase={storefrontBase}
                  applied={applied === index}
                  applying={applying === index}
                  busy={applying !== null}
                  onApply={() => apply(index)}
                  onAdjust={() => adjust(index)}
                  onDiscard={() => {
                    setResults((current) => (current ? { ...current, items: current.items.filter((_, position) => position !== index) } : current));
                    setApplied((current) => (current === null ? null : current === index ? null : current > index ? current - 1 : current));
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div ref={editorAnchor} id="editor-manual" className="scroll-mt-20 space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Editor manual</h2>
          <p className="text-sm text-muted-foreground">Ajuste cada detalhe e veja o resultado na loja real. {savedTheme ? "Editando o design salvo." : "A loja ainda usa o visual padrão: este é um ponto de partida."}</p>
        </div>
        <ThemeEditor
          key={seed.key}
          storeId={storeId}
          seed={seed.theme}
          savedTheme={savedTheme}
          storefrontBase={storefrontBase}
          onRestore={() => setSeed((current) => ({ theme: savedTheme ?? defaultTheme(brandColor), key: current.key + 1 }))}
        />
      </div>
    </div>
  );
}
