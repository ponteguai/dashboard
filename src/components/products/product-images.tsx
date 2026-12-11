"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { ImageUploader } from "@/components/forms/image-uploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UploadsConfig } from "@/lib/domain/uploads";
import { isImageUrl } from "@/lib/domain/urls";

const MAX_IMAGES = 8;

interface ProductImagesProps {
  defaultUrls?: string[];
  error?: string;
  /** Store used to request upload tickets (null when the tenant has no store yet). */
  storeId: string | null;
  uploads: UploadsConfig;
  /** Reports whether an image is being uploaded, so the form can hold its submit button. */
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Product photos: upload (drag & drop / picker, reorder, remove) with the URL field kept as an advanced fallback.
 * Posts the final list as a JSON array in `imageUrls`; the first image is the main one.
 */
export function ProductImages({ defaultUrls = [], error, storeId, uploads, onBusyChange }: ProductImagesProps) {
  const [urls, setUrls] = useState<string[]>(defaultUrls);
  const [manual, setManual] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);

  function addManual() {
    const url = manual.trim();
    if (!url) return;
    if (!isImageUrl(url)) return setManualError("Use uma URL completa que comece com https://");
    if (urls.includes(url)) return setManualError("Esta imagem já está na lista.");
    if (urls.length >= MAX_IMAGES) return setManualError(`No máximo ${MAX_IMAGES} imagens.`);
    setUrls((current) => [...current, url]);
    setManual("");
    setManualError(null);
  }

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">Imagens</legend>
      <input type="hidden" name="imageUrls" value={JSON.stringify(urls)} />
      <ImageUploader storeId={storeId} purpose="product" value={urls} onChange={setUrls} max={MAX_IMAGES} config={uploads} label="Imagens do produto" reorderable onBusyChange={onBusyChange} />
      <p className="text-xs text-muted-foreground">
        {urls.length} de {MAX_IMAGES} · a primeira é a imagem principal
      </p>

      <details className="rounded-lg border border-border px-3 py-2 text-sm" open={!uploads.enabled || !storeId}>
        <summary className="cursor-pointer font-medium">Avançado: adicionar por URL</summary>
        <div className="mt-3 space-y-2">
          <div className="flex gap-2">
            <Input
              aria-label="URL da imagem"
              value={manual}
              inputMode="url"
              placeholder="https://…"
              maxLength={500}
              aria-invalid={manualError ? true : undefined}
              onChange={(event) => {
                setManual(event.target.value);
                setManualError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addManual();
                }
              }}
            />
            <Button type="button" variant="outline" disabled={urls.length >= MAX_IMAGES || manual.trim() === ""} onClick={addManual}>
              <Plus aria-hidden="true" />
              Adicionar
            </Button>
          </div>
          {manualError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {manualError}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">Use quando a imagem já está hospedada em outro lugar (URL pública https).</p>
        </div>
      </details>

      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
