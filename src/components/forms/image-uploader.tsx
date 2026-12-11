"use client";

import { useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImageOff, Loader2, Trash2, UploadCloud, X } from "lucide-react";
import { requestUploadTicketAction } from "@/app/(dashboard)/stores/upload-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { hasActiveUploads, isActive, overallProgress, uploadReducer } from "@/lib/domain/upload-queue";
import {
  addUploadedUrl,
  API_MAX_UPLOAD_BYTES,
  DEFAULT_UPLOAD_MAX_BYTES,
  formatMegabytes,
  isUploadOriginAllowed,
  moveItem,
  planFiles,
  removeAt,
  UPLOAD_ACCEPT,
  type UploadPurpose,
  type UploadsConfig,
} from "@/lib/domain/uploads";
import { isImageUrl } from "@/lib/domain/urls";
import { putFailureMessage, putFile } from "@/lib/uploads/xhr";
import { cn } from "@/lib/utils";

export interface ImageUploaderProps {
  /** Store the upload tickets are requested for (any store of the tenant works for product images). */
  storeId: string | null;
  purpose: UploadPurpose;
  /** Current image URLs (controlled). */
  value: string[];
  onChange: React.Dispatch<React.SetStateAction<string[]>>;
  /** 1 = a single image (the logo): a new upload replaces it. */
  max: number;
  config: UploadsConfig;
  /** Accessible name of the whole control, e.g. "Imagens do produto". */
  label: string;
  /** Show move-left/right buttons (ordered lists such as product photos). */
  reorderable?: boolean;
  disabled?: boolean;
  /** Reports when uploads start/finish, so a surrounding form can hold its submit button meanwhile. */
  onBusyChange?: (busy: boolean) => void;
}

let sequence = 0;
const nextId = () => `upload-${Date.now()}-${(sequence += 1)}`;

function Thumb({ url, className }: { url: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!isImageUrl(url) || failed) {
    return (
      <span className={cn("flex items-center justify-center rounded-md border border-dashed border-input text-muted-foreground", className)}>
        <ImageOff aria-hidden="true" className="size-5" />
        <span className="sr-only">Sem pré-visualização</span>
      </span>
    );
  }
  return (
    // Tenant/storage URLs: a plain <img> avoids proxying arbitrary hosts through the Next image optimizer
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(true)} className={cn("rounded-md border border-border object-cover", className)} />
  );
}

/**
 * Image upload with drag & drop and a file picker. Two steps per file: a Server Action asks the API for a signed URL
 * (the Clerk token stays on the server), then the browser PUTs the bytes straight to the storage with exactly the headers
 * of the ticket, reporting progress through XHR. The resulting public URL is added to `value`.
 */
export function ImageUploader({ storeId, purpose, value, onChange, max, config, label, reorderable = false, disabled = false, onBusyChange }: ImageUploaderProps) {
  const inputId = useId();
  const hintId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [queue, dispatch] = useReducer(uploadReducer, []);
  const [controllers] = useState(() => new Map<string, AbortController>());
  const [dragging, setDragging] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const [learnedMax, setLearnedMax] = useState<number | null>(null);

  // Leaving the page cancels what is still in flight
  useEffect(
    () => () => {
      for (const controller of controllers.values()) controller.abort();
    },
    [controllers],
  );

  const single = max <= 1;
  const active = queue.filter(isActive).length;
  const freeSlots = single ? 1 : Math.max(0, max - value.length - active);
  const unavailable = disabled || !config.enabled || !storeId;
  const sizeLimit = learnedMax ?? DEFAULT_UPLOAD_MAX_BYTES;

  const unavailableReason = useMemo(() => {
    if (!config.enabled) return "O envio de imagens ainda não foi habilitado nesta instalação. Use a URL da imagem (opção avançada).";
    if (!storeId) return "Crie uma loja para poder enviar imagens. Enquanto isso, use a URL da imagem (opção avançada).";
    return null;
  }, [config.enabled, storeId]);

  async function startUpload(file: File, contentType: string) {
    if (!storeId) return;
    const id = nextId();
    const controller = new AbortController();
    controllers.set(id, controller);
    dispatch({ type: "add", id, name: file.name, size: file.size });
    const finish = (message: string | null) => {
      controllers.delete(id);
      if (message) {
        dispatch({ type: "fail", id, message });
        setAnnouncement(`${file.name}: ${message}`);
      }
    };

    let ticketResult: Awaited<ReturnType<typeof requestUploadTicketAction>>;
    try {
      ticketResult = await requestUploadTicketAction({ storeId, contentType, sizeBytes: file.size, purpose });
    } catch {
      return finish("Não foi possível preparar o envio. Verifique sua conexão e tente novamente.");
    }
    if (controller.signal.aborted) return finish(null);
    if (!ticketResult.ok) return finish(ticketResult.error);
    const { ticket } = ticketResult;
    setLearnedMax(ticket.maxBytes);

    if (file.size > ticket.maxBytes) return finish(`A imagem tem ${formatMegabytes(file.size)}; o máximo é ${formatMegabytes(ticket.maxBytes)}.`);
    if (!isUploadOriginAllowed(ticket.uploadUrl, config)) {
      return finish("O endereço de armazenamento não está liberado neste painel. Peça ao administrador para configurar NEXT_PUBLIC_STORAGE_ORIGIN.");
    }

    dispatch({ type: "ticket", id });
    const result = await putFile({ ticket, file, signal: controller.signal, onProgress: (loaded, total) => dispatch({ type: "progress", id, loaded, total }) });
    if (!result.ok) return finish(result.reason === "aborted" ? null : putFailureMessage(result));

    controllers.delete(id);
    onChange((current) => addUploadedUrl(current, ticket.publicUrl, max));
    dispatch({ type: "done", id, url: ticket.publicUrl });
    dispatch({ type: "dismiss", id });
    setAnnouncement(`${file.name}: imagem enviada.`);
  }

  function handleFiles(files: File[]) {
    if (unavailable || locked || files.length === 0) return;
    const plan = planFiles(files, freeSlots, learnedMax ?? API_MAX_UPLOAD_BYTES);
    setProblems(plan.rejected);
    for (const { file, contentType } of plan.accepted) void startUpload(file, contentType);
  }

  function cancel(id: string) {
    controllers.get(id)?.abort();
    controllers.delete(id);
    dispatch({ type: "cancel", id });
    setAnnouncement("Envio cancelado.");
  }

  const busy = hasActiveUploads(queue);
  // A single-image control (the logo) takes one upload at a time: a second one would replace the first mid-flight
  const locked = single && busy;

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  return (
    <div className="space-y-3" role="group" aria-label={label} aria-busy={busy || undefined}>
      {value.length > 0 ? (
        <ul className={cn("grid gap-3", single ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4")}>
          {value.map((url, index) => (
            <li key={url} className="space-y-1.5 rounded-lg border border-border p-2">
              <Thumb url={url} className={single ? "h-24 w-full object-contain" : "aspect-square w-full"} />
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs text-muted-foreground">{single ? "Imagem atual" : index === 0 ? "Principal" : `Imagem ${index + 1}`}</span>
                <span className="flex shrink-0 items-center">
                  {reorderable && value.length > 1 ? (
                    <>
                      <Button type="button" variant="ghost" size="icon-sm" disabled={disabled || index === 0} aria-label={`Mover imagem ${index + 1} para antes`} onClick={() => onChange((current) => moveItem(current, index, -1))}>
                        <ArrowLeft aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" disabled={disabled || index === value.length - 1} aria-label={`Mover imagem ${index + 1} para depois`} onClick={() => onChange((current) => moveItem(current, index, 1))}>
                        <ArrowRight aria-hidden="true" />
                      </Button>
                    </>
                  ) : null}
                  <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={`Remover imagem ${index + 1}`} onClick={() => onChange((current) => removeAt(current, index))}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {queue.length > 0 ? (
        <ul className="space-y-2">
          {queue.map((item) => (
            <li key={item.id} className="rounded-lg border border-border p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-medium">{item.name}</span>
                {isActive(item) ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => cancel(item.id)}>
                    <X aria-hidden="true" />
                    Cancelar
                  </Button>
                ) : (
                  <Button type="button" variant="ghost" size="sm" onClick={() => dispatch({ type: "dismiss", id: item.id })}>
                    Dispensar
                  </Button>
                )}
              </div>
              {isActive(item) ? (
                <div className="mt-2 space-y-1">
                  <div
                    role="progressbar"
                    aria-label={`Enviando ${item.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={item.status === "uploading" ? item.progress : undefined}
                    className="h-2 overflow-hidden rounded-full bg-muted"
                  >
                    <div className={cn("h-full rounded-full bg-primary transition-[width]", item.status === "requesting" && "w-1/4 animate-pulse")} style={item.status === "uploading" ? { width: `${item.progress}%` } : undefined} />
                  </div>
                  <p className="text-xs text-muted-foreground">{item.status === "requesting" ? "Preparando o envio…" : `Enviando… ${item.progress}%`}</p>
                </div>
              ) : null}
              {item.status === "error" ? (
                <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
                  {item.error}
                </p>
              ) : null}
              {item.status === "cancelled" ? <p className="mt-1.5 text-xs text-muted-foreground">Envio cancelado.</p> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {unavailableReason ? (
        <Alert tone="info">{unavailableReason}</Alert>
      ) : (
        <div
          onDragEnter={(event) => {
            event.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            handleFiles(Array.from(event.dataTransfer.files));
          }}
          className={cn(
            "flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors",
            dragging ? "border-primary bg-primary/5" : "border-input",
            (disabled || freeSlots === 0) && "opacity-60",
          )}
        >
          <UploadCloud aria-hidden="true" className="size-6 text-muted-foreground" />
          <p className="text-sm">{single ? "Arraste uma imagem aqui ou" : "Arraste imagens aqui ou"}</p>
          <input
            ref={fileInput}
            id={inputId}
            type="file"
            accept={UPLOAD_ACCEPT}
            multiple={!single}
            className="sr-only"
            tabIndex={-1}
            aria-describedby={hintId}
            disabled={disabled || freeSlots === 0 || locked}
            onChange={(event) => {
              handleFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
          <Button type="button" variant="outline" size="sm" disabled={disabled || freeSlots === 0 || locked} aria-describedby={hintId} onClick={() => fileInput.current?.click()}>
            {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <UploadCloud aria-hidden="true" />}
            {single ? "Escolher imagem" : "Escolher imagens"}
          </Button>
          <p id={hintId} className="text-xs text-muted-foreground">
            JPEG, PNG, WebP ou AVIF, até {formatMegabytes(sizeLimit)} cada
            {single ? "." : `. ${value.length + active} de ${max}${freeSlots === 0 ? ": limite atingido" : ""}.`}
          </p>
          {busy ? <p className="text-xs text-muted-foreground">Enviando {active} {active === 1 ? "imagem" : "imagens"}… {overallProgress(queue)}%</p> : null}
        </div>
      )}

      {problems.length > 0 ? (
        <Alert tone="danger">
          <ul className="list-disc space-y-0.5 pl-4">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </Alert>
      ) : null}

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
