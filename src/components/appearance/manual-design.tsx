"use client";

import { useState } from "react";
import type { StoreTheme } from "@/lib/api/types";
import { defaultTheme } from "@/lib/domain/theme";
import { ThemeEditor } from "./theme-editor";

interface ManualDesignProps {
  storeId: string;
  savedTheme: StoreTheme | null;
  /** The store's brand color, used as the starting point of a brand-new design. */
  brandColor: string | null;
  storefrontBase: string | null;
}

/** The manual design editor, seeded with the saved design (or a starting point from the brand color). */
export function ManualDesign({ storeId, savedTheme, brandColor, storefrontBase }: ManualDesignProps) {
  const [seed, setSeed] = useState<{ theme: StoreTheme; key: number }>(() => ({ theme: savedTheme ?? defaultTheme(brandColor), key: 0 }));

  return (
    <div id="editor-manual" className="scroll-mt-20 space-y-3">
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
  );
}
