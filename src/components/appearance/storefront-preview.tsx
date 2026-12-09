"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, Monitor, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ScaledFrameProps {
  src: string;
  title: string;
  /** Virtual viewport of the page inside the iframe. */
  width: number;
  height: number;
  /** The scaled frame never grows taller than this many CSS pixels. */
  maxHeight?: number;
  className?: string;
}

/**
 * Embeds the REAL storefront at a virtual viewport (e.g. 1280x800) scaled down to fit the available width, so previews are
 * small but layout-faithful. Lazy-loaded; scripts allowed (the storefront is an app) but nothing else.
 */
export function ScaledFrame({ src, title, width, height, maxHeight = 720, className }: ScaledFrameProps) {
  const holder = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setAvailable(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scale = available > 0 ? Math.min(1, available / width, maxHeight / height) : 0.3;

  return (
    <div ref={holder} className={cn("w-full", className)}>
      <div className="mx-auto overflow-hidden rounded-lg border border-border bg-white shadow-sm" style={{ width: width * scale, height: height * scale }}>
        <iframe
          src={src}
          title={title}
          loading="lazy"
          sandbox="allow-scripts allow-same-origin"
          referrerPolicy="no-referrer"
          style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left", border: 0 }}
        />
      </div>
    </div>
  );
}

const DEVICES = {
  desktop: { label: "Computador", width: 1280, height: 800, icon: Monitor },
  mobile: { label: "Celular", width: 390, height: 780, icon: Smartphone },
} as const;

type Device = keyof typeof DEVICES;

interface StorefrontPreviewProps {
  /** The storefront address is known (`NEXT_PUBLIC_STOREFRONT_URL` or a domain); when false an explanation is shown. */
  configured: boolean;
  /** Full URL of the storefront (with `?preview=` when previewing a theme); null while it is being prepared. */
  url: string | null;
  title: string;
  /** Shown while a new preview is being prepared. */
  busy?: boolean;
  /** Short note under the frame. */
  hint?: React.ReactNode;
}

/** Live preview with a desktop/mobile switch. */
export function StorefrontPreview({ configured, url, title, busy = false, hint }: StorefrontPreviewProps) {
  const [device, setDevice] = useState<Device>("desktop");
  const spec = DEVICES[device];

  if (!configured) {
    return (
      <div className="rounded-lg border border-dashed border-input p-6 text-center text-sm text-muted-foreground">
        A pré-visualização precisa do endereço da vitrine. Defina <code>NEXT_PUBLIC_STOREFRONT_URL</code> (ou ative um domínio próprio da loja) no painel.
      </div>
    );
  }
  if (!url) {
    return (
      <div role="status" className="flex h-48 items-center justify-center rounded-lg border border-dashed border-input text-sm text-muted-foreground">
        Preparando a pré-visualização…
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Tamanho da pré-visualização" className="inline-flex rounded-lg border border-input p-0.5">
          {(Object.keys(DEVICES) as Device[]).map((key) => {
            const Icon = DEVICES[key].icon;
            return (
              <Button key={key} size="sm" variant={device === key ? "secondary" : "ghost"} aria-pressed={device === key} onClick={() => setDevice(key)}>
                <Icon aria-hidden="true" />
                {DEVICES[key].label}
              </Button>
            );
          })}
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {busy ? (
            <span role="status" className="animate-pulse">
              Atualizando pré-visualização…
            </span>
          ) : null}
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
            Abrir em nova aba <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
        </div>
      </div>
      <div className={cn("transition-opacity", busy && "opacity-60")}>
        <ScaledFrame key={`${device}-${url}`} src={url} title={title} width={spec.width} height={spec.height} maxHeight={device === "mobile" ? 620 : 640} />
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
