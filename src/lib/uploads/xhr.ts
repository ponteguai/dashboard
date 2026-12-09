/** The slice of XMLHttpRequest the upload uses (so tests can provide a fake). */
export interface XhrLike {
  upload: { onprogress: ((event: { loaded: number; total: number; lengthComputable: boolean }) => void) | null };
  status: number;
  timeout: number;
  withCredentials: boolean;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  onabort: (() => void) | null;
  ontimeout: (() => void) | null;
  open(method: string, url: string): void;
  setRequestHeader(name: string, value: string): void;
  send(body: Blob): void;
  abort(): void;
}

export type PutResult = { ok: true } | { ok: false; reason: "aborted" | "network" | "timeout" | "http"; status?: number };

export interface PutOptions {
  ticket: { uploadUrl: string; headers: Record<string, string> };
  file: Blob;
  onProgress?: (loaded: number, total: number) => void;
  signal?: AbortSignal;
  /** Whole-request budget; large files on slow links need minutes. */
  timeoutMs?: number;
  createXhr?: () => XhrLike;
}

const DEFAULT_TIMEOUT_MS = 10 * 60_000;

/**
 * PUTs the file straight to the storage with exactly the headers of the ticket (XHR, because `fetch` cannot report
 * upload progress). Cross-origin: the bucket must allow this dashboard's origin (CORS) and the CSP `connect-src`.
 * Never sends cookies or the Clerk token. Resolves with a result instead of throwing.
 */
export function putFile({ ticket, file, onProgress, signal, timeoutMs = DEFAULT_TIMEOUT_MS, createXhr = () => new XMLHttpRequest() as unknown as XhrLike }: PutOptions): Promise<PutResult> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve({ ok: false, reason: "aborted" });

    const xhr = createXhr();
    let settled = false;
    const finish = (result: PutResult) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      resolve(result);
    };
    const onAbort = () => {
      xhr.abort();
      finish({ ok: false, reason: "aborted" });
    };

    xhr.open("PUT", ticket.uploadUrl);
    xhr.withCredentials = false;
    xhr.timeout = timeoutMs;
    for (const [name, value] of Object.entries(ticket.headers)) xhr.setRequestHeader(name, value);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded, event.total);
    };
    xhr.onload = () => finish(xhr.status >= 200 && xhr.status < 300 ? { ok: true } : { ok: false, reason: "http", status: xhr.status });
    xhr.onerror = () => finish({ ok: false, reason: "network" });
    xhr.ontimeout = () => finish({ ok: false, reason: "timeout" });
    xhr.onabort = () => finish({ ok: false, reason: "aborted" });
    signal?.addEventListener("abort", onAbort, { once: true });

    xhr.send(file);
  });
}

/** pt-BR text for a failed PUT. */
export function putFailureMessage(result: Extract<PutResult, { ok: false }>): string {
  switch (result.reason) {
    case "aborted":
      return "Envio cancelado.";
    case "timeout":
      return "O envio demorou demais. Verifique sua conexão e tente novamente.";
    case "network":
      return "Falha de rede durante o envio. Verifique sua conexão e tente novamente. Se persistir, o armazenamento pode não estar liberando este endereço (CORS): avise o administrador.";
    case "http": {
      const status = result.status ?? 0;
      if (status === 401 || status === 403) return "A autorização de envio expirou ou foi recusada. Tente enviar de novo.";
      if (status === 400 || status === 415) return "O armazenamento recusou o arquivo (tipo ou conteúdo inválido).";
      if (status === 409) return "Este arquivo já foi enviado. Tente enviar de novo.";
      if (status === 413) return "O armazenamento recusou o arquivo: ele é grande demais.";
      if (status === 429) return "Muitos envios em pouco tempo. Aguarde um instante e tente de novo.";
      if (status >= 500) return "O armazenamento está indisponível no momento. Tente novamente em instantes.";
      return `O armazenamento recusou o envio (erro ${status || "desconhecido"}).`;
    }
  }
}
