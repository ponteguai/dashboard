"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { saveThemeAction } from "@/app/(dashboard)/stores/theme-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useRunAction } from "@/hooks/use-run-action";
import type { StoreTheme } from "@/lib/api/types";
import { StorefrontPreview } from "./storefront-preview";
import { ThemeSummary } from "./theme-summary";

interface CurrentDesignProps {
  storeId: string;
  /** The saved design; null = default look. */
  theme: StoreTheme | null;
  /** Whether the storefront address is configured. */
  configured: boolean;
  /** Address to embed: the store with a preview token of the saved theme, or the plain store address for the default look. */
  previewUrl: string | null;
  canManage: boolean;
}

/** What the store looks like today: summary, live preview (desktop/mobile) and "Voltar ao padrão". */
export function CurrentDesign({ storeId, theme, configured, previewUrl, canManage }: CurrentDesignProps) {
  const { run, pending } = useRunAction();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Design atual</CardTitle>
        {canManage && theme ? (
          <Button variant="outline" size="sm" onClick={() => setConfirmOpen(true)} disabled={pending}>
            <Undo2 aria-hidden="true" />
            Voltar ao padrão
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="space-y-3">
          {theme ? (
            <ThemeSummary theme={theme} showHex />
          ) : (
            <div className="space-y-1 text-sm">
              <p className="font-medium">Visual padrão da plataforma</p>
              <p className="text-muted-foreground">Esta loja ainda não tem um design próprio. Use o estúdio de IA ou o editor manual para criar um.</p>
            </div>
          )}
        </div>
        <StorefrontPreview
          configured={configured}
          url={previewUrl}
          title={theme ? "Pré-visualização do design salvo na loja real" : "Pré-visualização do visual padrão da loja"}
          hint={
            <>
              Se a pré-visualização ficar em branco, a loja pode estar bloqueando a exibição dentro do painel: a origem do painel precisa constar em{" "}
              <code>DASHBOARD_ORIGINS</code> da vitrine.
            </>
          }
        />
      </CardContent>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Voltar ao visual padrão?"
        description="O design personalizado é removido e a loja volta ao visual padrão da plataforma. Você pode gerar ou montar outro design depois."
        confirmLabel="Voltar ao padrão"
        destructive
        pending={pending}
        onConfirm={() => run(() => saveThemeAction(storeId, null), { onSuccess: () => setConfirmOpen(false) })}
      />
    </Card>
  );
}
