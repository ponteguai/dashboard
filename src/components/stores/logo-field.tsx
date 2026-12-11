"use client";

import { useState } from "react";
import { ImageUploader } from "@/components/forms/image-uploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UploadsConfig } from "@/lib/domain/uploads";
import { isImageUrl } from "@/lib/domain/urls";

interface LogoFieldProps {
  storeId: string;
  defaultUrl: string | null;
  error?: string;
  uploads: UploadsConfig;
  /** Reports whether an image is being uploaded (the form should not be saved meanwhile). */
  onUploadingChange?: (uploading: boolean) => void;
}

/** Store logo: upload an image (replaces the current one) or, as an advanced fallback, paste an https URL. Posts `logoUrl`. */
export function LogoField({ storeId, defaultUrl, error, uploads, onUploadingChange }: LogoFieldProps) {
  const [urls, setUrls] = useState<string[]>(defaultUrl ? [defaultUrl] : []);
  const [manual, setManual] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  // The message refers to the value that was submitted: it goes away once the logo changes
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const shownError = error && error !== dismissedError ? error : undefined;

  const changeUrls: React.Dispatch<React.SetStateAction<string[]>> = (next) => {
    setDismissedError(error ?? null);
    setUrls(next);
  };

  function applyManual() {
    const url = manual.trim();
    if (!url) return;
    if (!isImageUrl(url)) return setManualError("Use uma URL completa que comece com https://");
    changeUrls([url]);
    setManual("");
    setManualError(null);
  }

  return (
    <div className="space-y-3">
      <input type="hidden" name="logoUrl" value={urls[0] ?? ""} />
      <ImageUploader storeId={storeId} purpose="logo" value={urls} onChange={changeUrls} max={1} config={uploads} label="Logo da loja" onBusyChange={onUploadingChange} />
      <details className="rounded-lg border border-border px-3 py-2 text-sm" open={!uploads.enabled}>
        <summary className="cursor-pointer font-medium">Avançado: usar a URL de uma imagem</summary>
        <div className="mt-3 space-y-2">
          <div className="flex gap-2">
            <Input
              aria-label="URL do logo"
              value={manual}
              inputMode="url"
              placeholder="https://…"
              maxLength={500}
              aria-invalid={manualError ? true : undefined}
              aria-describedby={manualError ? "logo-url-error" : undefined}
              onChange={(event) => {
                setManual(event.target.value);
                setManualError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  applyManual();
                }
              }}
            />
            <Button type="button" variant="outline" disabled={manual.trim() === ""} onClick={applyManual}>
              Usar URL
            </Button>
          </div>
          {manualError ? (
            <p id="logo-url-error" role="alert" className="text-xs font-medium text-destructive">
              {manualError}
            </p>
          ) : null}
        </div>
      </details>
      {shownError ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {shownError}
        </p>
      ) : null}
    </div>
  );
}
