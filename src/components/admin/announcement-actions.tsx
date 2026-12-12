"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, Mail, RefreshCw, Send } from "lucide-react";
import { previewAnnouncementAction, sendAnnouncementAction, testAnnouncementAction } from "@/app/admin/announcements/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { useRunAction } from "@/hooks/use-run-action";
import type { AdminAnnouncementDetail, AdminAnnouncementPreview } from "@/lib/api/types";
import { audienceSizeText, recipientRolesText } from "@/lib/domain/announcements";

/** Preview, "send a test to me" and the real send (with a confirmation stating how many companies and e-mails). */
export function AnnouncementActions({ announcement, audience }: { announcement: AdminAnnouncementDetail; audience: string }) {
  const { run, pending } = useRunAction();
  const [preview, setPreview] = useState<AdminAnnouncementPreview | null>(null);
  const [confirming, setConfirming] = useState(false);
  const draft = announcement.status === "draft";
  const size = announcement.audienceSize;

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={pending} onClick={() => run(() => previewAnnouncementAction(announcement.id), { onSuccess: (result) => setPreview(result.preview) })}>
        <Eye aria-hidden="true" />
        Pré-visualizar
      </Button>
      <Button variant="outline" disabled={pending} onClick={() => run(() => testAnnouncementAction(announcement.id))}>
        <Mail aria-hidden="true" />
        Enviar teste para mim
      </Button>
      {draft ? (
        <Button disabled={pending || !size || size.emails === 0} onClick={() => setConfirming(true)}>
          <Send aria-hidden="true" />
          Enviar
        </Button>
      ) : null}

      <Dialog open={preview !== null} onOpenChange={(open) => (open ? undefined : setPreview(null))}>
        <DialogContent className="w-[min(96vw,48rem)]">
          <DialogHeader title="Pré-visualização" description={preview ? <>Assunto: {preview.subject}</> : undefined} />
          {preview ? (
            <div className="space-y-3">
              {/* The API escapes everything it renders; the sandbox still keeps scripts, forms and navigation out */}
              <iframe title="Pré-visualização do e-mail" sandbox="" srcDoc={preview.html} className="h-[60vh] w-full rounded-md border border-border bg-white" />
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">Versão em texto</summary>
                <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap rounded-md bg-secondary p-3 text-xs">{preview.text}</pre>
              </details>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {size ? (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={`Enviar para ${audienceSizeText(size)}?`}
          description={
            <>
              Público: {audience}; em cada empresa, {recipientRolesText(announcement.recipientRoles)}. O envio acontece em segundo plano, em lotes pequenos, e não pode ser
              desfeito nem editado depois. Cada endereço recebe uma única vez.
            </>
          }
          confirmLabel={`Enviar ${size.emails} ${size.emails === 1 ? "e-mail" : "e-mails"}`}
          pending={pending}
          onConfirm={() => run(() => sendAnnouncementAction(announcement.id, size.emails), { onSuccess: () => setConfirming(false) })}
        />
      ) : null}
    </div>
  );
}

const PROGRESS_REFRESH_MS = 5_000;

/** While an announcement is being sent, refreshes the page every 5 s (only while the tab is visible). */
export function AnnouncementProgressRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) startTransition(() => router.refresh());
    }, PROGRESS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);

  return (
    <Alert tone="info" title="Enviando">
      <span className="inline-flex items-center gap-2">
        <RefreshCw aria-hidden="true" className={pending ? "size-3 animate-spin" : "size-3"} />
        Os e-mails saem em lotes, com uma pausa entre eles. Esta página se atualiza sozinha a cada {PROGRESS_REFRESH_MS / 1000} s.
      </span>
    </Alert>
  );
}
