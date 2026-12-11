"use client";

import { useId, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImagePrepareError, prepareFailureMessage, prepareImage } from "@/lib/domain/image-prepare";
import {
  MAX_IMAGES,
  MAX_SOURCE_BYTES,
  REQUEST_BUDGET_BYTES,
  checkImageFile,
  formatKb,
  imageBudget,
  payloadBytes,
} from "@/lib/domain/image-resize";
import { cn } from "@/lib/utils";
import { canvasCodec } from "./canvas-codec";

export interface PreparedImage {
  id: string;
  name: string;
  /** `data:image/jpeg;base64,...` ready to send. Never logged. */
  dataUrl: string;
  /** Size of the re-encoded JPEG. */
  bytes: number;
  /** Size of the file the person picked. */
  originalBytes: number;
  width: number;
  height: number;
}

/** Reduces the file in the browser to fit what is left of the request budget (see `image-resize.ts`). */
async function compress(file: File, kept: PreparedImage[]): Promise<PreparedImage> {
  const budget = imageBudget(kept.reduce((sum, image) => sum + payloadBytes(image.dataUrl), 0), kept.length);
  try {
    const result = await prepareImage(file, canvasCodec, budget);
    return { id: crypto.randomUUID(), name: file.name, dataUrl: result.dataUrl, bytes: result.bytes, originalBytes: file.size, width: result.width, height: result.height };
  } catch (error) {
    throw new Error(prepareFailureMessage(error instanceof ImagePrepareError ? error.reason : "decode", file.name, budget));
  }
}

interface ImageDropzoneProps {
  images: PreparedImage[];
  onChange: (images: PreparedImage[]) => void;
  /** Reports while the picked files are being compressed (the form should not be submitted meanwhile). */
  onWorkingChange?: (working: boolean) => void;
  disabled?: boolean;
  error?: string;
}

/** Drag & drop or file picker for up to 3 reference images, compressed in the browser before upload. */
export function ImageDropzone({ images, onChange, onWorkingChange, disabled = false, error }: ImageDropzoneProps) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [working, setWorkingState] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);

  function setWorking(value: boolean) {
    setWorkingState(value);
    onWorkingChange?.(value);
  }

  async function addFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setWorking(true);
    const problems: string[] = [];
    let next = images;
    for (const file of files) {
      const check = checkImageFile(file, next.length);
      if (!check.ok) {
        problems.push(check.message);
        continue;
      }
      try {
        next = [...next, await compress(file, next)];
      } catch (error) {
        problems.push(error instanceof Error ? error.message : `${file.name}: não foi possível preparar esta imagem. Tente outra.`);
      }
    }
    onChange(next);
    setMessages(problems);
    setWorking(false);
    if (input.current) input.current.value = "";
  }

  const full = images.length >= MAX_IMAGES;
  const totalPayload = images.reduce((sum, image) => sum + payloadBytes(image.dataUrl), 0);

  return (
    <fieldset
      className="space-y-2"
      disabled={disabled}
      onPaste={(event) => {
        const pasted = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/") || file.type === "");
        if (pasted.length === 0 || full || working) return;
        event.preventDefault();
        void addFiles(pasted);
      }}
    >
      <legend className="text-sm font-medium">Imagens de referência (opcional)</legend>
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          if (!full) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!full && !working) void addFiles(event.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-input px-4 py-6 text-center text-sm transition-colors focus-within:ring-2 focus-within:ring-ring",
          dragging && "border-primary bg-primary-light/40",
          (full || disabled) && "cursor-not-allowed opacity-60",
        )}
      >
        <ImagePlus aria-hidden="true" className="size-6 text-muted-foreground" />
        <span className="font-medium">{full ? "Limite de imagens atingido" : "Arraste imagens aqui, cole (Ctrl+V) ou clique para escolher"}</span>
        <span className="text-xs text-muted-foreground">
          Logo, prints do Instagram, fotos de produtos, sites que você gosta. PNG, JPEG ou WebP (até {Math.round(MAX_SOURCE_BYTES / 1_000_000)} MB cada), até {MAX_IMAGES} imagens. Elas são reduzidas no seu
          navegador antes do envio.
        </span>
        <input
          ref={input}
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          disabled={full || disabled || working}
          className="sr-only"
          onChange={(event) => event.target.files && void addFiles(event.target.files)}
        />
      </label>

      <div aria-live="polite" className="min-h-4 text-xs">
        {working ? (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
            Preparando imagens…
          </span>
        ) : null}
        {messages.map((message) => (
          <p key={message} role="alert" className="font-medium text-destructive">
            {message}
          </p>
        ))}
        {error ? (
          <p role="alert" className="font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      {images.length > 0 ? (
        <>
          <ul className="grid grid-cols-3 gap-3">
            {images.map((image, index) => (
              <li key={image.id} className="space-y-1 rounded-lg border border-border p-2">
                {/* Local data URL produced by this component; not a remote address */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.dataUrl} alt={`Imagem ${index + 1}: ${image.name}`} className="aspect-square w-full rounded-md object-cover" />
                <div className="flex items-center justify-between gap-1">
                  <span className="min-w-0 text-xs text-muted-foreground">
                    <span className="block truncate">{image.width} × {image.height}</span>
                    <span className="block truncate">{formatKb(image.originalBytes)} → {formatKb(image.bytes)}</span>
                  </span>
                  <Button variant="ghost" size="icon-sm" disabled={working} aria-label={`Remover imagem ${index + 1}`} onClick={() => onChange(images.filter((entry) => entry.id !== image.id))}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Tamanho final no envio: {formatKb(totalPayload)} de no máximo {formatKb(REQUEST_BUDGET_BYTES)}.
          </p>
        </>
      ) : null}
    </fieldset>
  );
}
