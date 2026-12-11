"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, QrCode, RefreshCw, Smartphone } from "lucide-react";
import { channelStatusAction, connectChannelAction, type PairingData } from "@/app/(dashboard)/channels/actions";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import type { Channel, ChannelStatus } from "@/lib/api/types";
import { CHANNEL_POLL_INTERVAL_MS, CHANNEL_POLL_TIMEOUT_MS, startPolling } from "@/lib/domain/polling";
import { formatPhone } from "@/lib/domain/assistant";

interface PairingContentProps {
  channel: Channel;
  /** QR/pairing code already returned when the channel was created. */
  initial: PairingData | null;
  onClose: () => void;
}

/**
 * Body of the pairing dialog (mounted only while the dialog is open, so polling stops when it closes).
 * Shows the QR code / pairing code exactly as the API returned them and checks the status every few seconds,
 * for a limited time. The status check never asks the gateway for a new QR code.
 */
function PairingContent({ channel, initial, onClose }: PairingContentProps) {
  const router = useRouter();
  const [pairing, setPairing] = useState<PairingData | null>(initial);
  const [status, setStatus] = useState<ChannelStatus>(channel.status);
  const [loading, setLoading] = useState(initial === null);
  const [error, setError] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const fetchQr = useCallback(async () => {
    try {
      const result = await connectChannelAction(channel.id);
      if (!mounted.current) return;
      if (result.ok) {
        setPairing({ qrSrc: result.qrSrc, pairingCode: result.pairingCode });
        setStatus(result.status);
      } else {
        setError(result.error);
      }
    } catch {
      if (mounted.current) setError("Não foi possível pedir um novo QR code. Tente novamente.");
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [channel.id]);

  const requestQr = () => {
    setLoading(true);
    setError(null);
    void fetchQr();
  };

  // First QR code when the dialog opens without one
  useEffect(() => {
    if (initial !== null) return;
    const timer = setTimeout(() => void fetchQr(), 0);
    return () => clearTimeout(timer);
  }, [initial, fetchQr]);

  // Status polling: only while this component is mounted (dialog open), every few seconds, up to a limit
  useEffect(() => {
    const stop = startPolling({
      intervalMs: CHANNEL_POLL_INTERVAL_MS,
      timeoutMs: CHANNEL_POLL_TIMEOUT_MS,
      tick: async () => {
        const result = await channelStatusAction(channel.id);
        if (!result.ok) throw new Error(result.error);
        return result;
      },
      isDone: (result) => result.status === "connected",
      onResult: (result) => setStatus(result.status),
      onDone: () => {
        toast.success("WhatsApp conectado!");
        router.refresh();
        onCloseRef.current();
      },
      onTimeout: () => setTimedOut(true),
    });
    return stop;
  }, [channel.id, attempt, router]);

  const connected = status === "connected";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">Status atual</span>
        <span className="flex items-center gap-2">
          {!connected && !timedOut ? (
            <span role="status" className="flex items-center gap-1 text-xs text-muted-foreground">
              <Loader2 aria-hidden="true" className="size-3 animate-spin" />
              Aguardando conexão…
            </span>
          ) : null}
          <StatusBadge kind="channel" status={status} />
        </span>
      </div>

      {connected ? (
        <Alert tone="success" title="Este número já está conectado">
          {channel.phoneNumber ? formatPhone(channel.phoneNumber) : "O canal está pronto para receber mensagens."}
        </Alert>
      ) : (
        <>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>No celular, abra o WhatsApp e vá em <strong>Aparelhos conectados</strong>.</li>
            <li>Toque em <strong>Conectar um aparelho</strong>.</li>
            <li>Aponte a câmera para o QR code abaixo{pairing?.pairingCode ? " ou use o código de pareamento" : ""}.</li>
          </ol>

          <div className="flex min-h-64 items-center justify-center rounded-lg border border-border bg-white p-3">
            {loading ? (
              <div role="status" className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
                <Loader2 aria-hidden="true" className="size-6 animate-spin" />
                Gerando QR code…
              </div>
            ) : pairing?.qrSrc ? (
              // Validated data: URL (raster image only); never an arbitrary address
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pairing.qrSrc} alt="QR code para conectar o WhatsApp" width={256} height={256} className="size-64 [image-rendering:pixelated]" />
            ) : (
              <p className="max-w-xs text-center text-sm text-muted-foreground">O gateway não enviou um QR code. Use o código de pareamento (se houver) ou gere um novo QR code.</p>
            )}
          </div>

          {pairing?.pairingCode ? (
            <div className="rounded-lg border border-border bg-secondary/50 p-3 text-center">
              <p className="text-xs text-muted-foreground">Código de pareamento (digite no WhatsApp)</p>
              <p className="mt-1 font-mono text-xl font-semibold tracking-widest">{pairing.pairingCode}</p>
            </div>
          ) : null}

          <p className="text-xs text-muted-foreground">O QR code expira em cerca de um minuto. Se o WhatsApp não aceitar, gere um novo.</p>
        </>
      )}

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {timedOut && !connected ? (
        <Alert tone="warning" title="Ainda não conectou">
          Paramos de verificar automaticamente. Depois de escanear, clique em “Continuar verificando”.
        </Alert>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        {!connected ? (
          <Button variant="outline" size="sm" disabled={loading} onClick={requestQr}>
            <RefreshCw aria-hidden="true" className={loading ? "animate-spin" : undefined} />
            Novo QR code
          </Button>
        ) : null}
        {timedOut && !connected ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setTimedOut(false);
              setAttempt((value) => value + 1);
            }}
          >
            <CheckCircle2 aria-hidden="true" />
            Continuar verificando
          </Button>
        ) : null}
        <Button size="sm" onClick={onClose}>
          {connected ? "Concluir" : "Fechar"}
        </Button>
      </div>
    </div>
  );
}

interface PairingDialogProps {
  channel: Channel | null;
  initial: PairingData | null;
  onClose: () => void;
}

export function PairingDialog({ channel, initial, onClose }: PairingDialogProps) {
  return (
    <Dialog open={channel !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {channel ? (
          <>
            <DialogHeader
              title={`Conectar ${channel.name}`}
              description={channel.integration === "cloud" ? "Canal da API oficial: o status é atualizado automaticamente." : "Escaneie o QR code com o WhatsApp do número que será usado pelo agente."}
            />
            <PairingContent key={channel.id} channel={channel} initial={initial} onClose={onClose} />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function PairingTriggerIcon({ integration }: { integration: Channel["integration"] }) {
  return integration === "cloud" ? <Smartphone aria-hidden="true" /> : <QrCode aria-hidden="true" />;
}
