import { describe, expect, it, vi } from "vitest";
import { putFailureMessage, putFile, type XhrLike } from "./xhr";

class FakeXhr implements XhrLike {
  upload: XhrLike["upload"] = { onprogress: null };
  status = 0;
  timeout = 0;
  withCredentials = true;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  opened: { method: string; url: string } | null = null;
  headers: Record<string, string> = {};
  sent: Blob | null = null;
  aborted = false;

  open(method: string, url: string) {
    this.opened = { method, url };
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: Blob) {
    this.sent = body;
  }
  abort() {
    this.aborted = true;
    this.onabort?.();
  }
}

const ticket = { uploadUrl: "https://storage.test/upload?token=abc", headers: { "Content-Type": "image/png", "x-upsert": "false" } };
const blob = new Blob(["x"], { type: "image/png" });

function start(options: Partial<Parameters<typeof putFile>[0]> = {}) {
  const xhr = new FakeXhr();
  const promise = putFile({ ticket, file: blob, createXhr: () => xhr, ...options });
  return { xhr, promise };
}

describe("putFile", () => {
  it("PUTs the file to the ticket URL with exactly the ticket headers, without credentials", async () => {
    const { xhr, promise } = start();
    xhr.status = 200;
    xhr.onload?.();

    await expect(promise).resolves.toEqual({ ok: true });
    expect(xhr.opened).toEqual({ method: "PUT", url: ticket.uploadUrl });
    expect(xhr.headers).toEqual(ticket.headers);
    expect(xhr.withCredentials).toBe(false);
    expect(xhr.sent).toBe(blob);
    expect(xhr.timeout).toBe(10 * 60_000);
  });

  it("accepts any 2xx (Supabase answers 200, the local adapter 204)", async () => {
    for (const status of [200, 201, 204]) {
      const { xhr, promise } = start();
      xhr.status = status;
      xhr.onload?.();
      await expect(promise).resolves.toEqual({ ok: true });
    }
  });

  it("reports progress only when the length is computable", async () => {
    const onProgress = vi.fn();
    const { xhr, promise } = start({ onProgress });
    xhr.upload.onprogress?.({ loaded: 5, total: 10, lengthComputable: true });
    xhr.upload.onprogress?.({ loaded: 6, total: 0, lengthComputable: false });
    xhr.onerror?.();
    await promise;
    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenCalledWith(5, 10);
  });

  it("maps HTTP failures, network errors and timeouts to results (never throws)", async () => {
    const http = start();
    http.xhr.status = 403;
    http.xhr.onload?.();
    await expect(http.promise).resolves.toEqual({ ok: false, reason: "http", status: 403 });

    const network = start();
    network.xhr.onerror?.();
    await expect(network.promise).resolves.toEqual({ ok: false, reason: "network" });

    const timeout = start({ timeoutMs: 1234 });
    expect(timeout.xhr.timeout).toBe(1234);
    timeout.xhr.ontimeout?.();
    await expect(timeout.promise).resolves.toEqual({ ok: false, reason: "timeout" });
  });

  it("aborts the request when the signal fires, and ignores events after that", async () => {
    const controller = new AbortController();
    const { xhr, promise } = start({ signal: controller.signal });
    controller.abort();

    await expect(promise).resolves.toEqual({ ok: false, reason: "aborted" });
    expect(xhr.aborted).toBe(true);
    xhr.status = 200;
    xhr.onload?.(); // too late: the promise already settled as aborted
  });

  it("does not even send when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const { xhr, promise } = start({ signal: controller.signal });
    await expect(promise).resolves.toEqual({ ok: false, reason: "aborted" });
    expect(xhr.sent).toBeNull();
  });

  it("settles once: a failure after success changes nothing", async () => {
    const { xhr, promise } = start();
    xhr.status = 200;
    xhr.onload?.();
    xhr.onerror?.();
    await expect(promise).resolves.toEqual({ ok: true });
  });
});

describe("putFailureMessage", () => {
  const message = (result: Parameters<typeof putFailureMessage>[0]) => putFailureMessage(result);

  it("explains each failure in pt-BR", () => {
    expect(message({ ok: false, reason: "aborted" })).toBe("Envio cancelado.");
    expect(message({ ok: false, reason: "timeout" })).toMatch(/demorou demais/);
    expect(message({ ok: false, reason: "network" })).toMatch(/Falha de rede.*CORS/);
    expect(message({ ok: false, reason: "http", status: 403 })).toMatch(/expirou ou foi recusada/);
    expect(message({ ok: false, reason: "http", status: 401 })).toMatch(/expirou ou foi recusada/);
    expect(message({ ok: false, reason: "http", status: 400 })).toMatch(/tipo ou conteúdo/);
    expect(message({ ok: false, reason: "http", status: 413 })).toMatch(/grande demais/);
    expect(message({ ok: false, reason: "http", status: 409 })).toMatch(/já foi enviado/);
    expect(message({ ok: false, reason: "http", status: 429 })).toMatch(/Muitos envios/);
    expect(message({ ok: false, reason: "http", status: 503 })).toMatch(/indisponível/);
    expect(message({ ok: false, reason: "http", status: 418 })).toContain("erro 418");
  });
});
