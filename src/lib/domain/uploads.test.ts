import { describe, expect, it } from "vitest";
import {
  addUploadedUrl,
  API_MAX_UPLOAD_BYTES,
  detectContentType,
  formatMegabytes,
  isTicketExpired,
  isUploadOriginAllowed,
  moveItem,
  parseUploadTicket,
  pickUploadStoreId,
  planFiles,
  removeAt,
  uploadsConfigFromEnv,
  validateImageFile,
} from "./uploads";

const MB = 1024 * 1024;
const file = (name: string, size: number, type: string) => ({ name, size, type });

describe("formatMegabytes", () => {
  it("uses binary megabytes like the API, with a pt-BR decimal comma", () => {
    expect(formatMegabytes(5 * MB)).toBe("5 MB");
    expect(formatMegabytes(1.5 * MB)).toBe("1,5 MB");
    expect(formatMegabytes(25 * MB)).toBe("25 MB");
    expect(formatMegabytes(0.25 * MB)).toBe("0,3 MB");
  });
});

describe("detectContentType", () => {
  it("trusts an allowed MIME type, refuses the others and falls back to the extension only when the browser sent none", () => {
    expect(detectContentType(file("a.jpg", 1, "image/jpeg"))).toBe("image/jpeg");
    expect(detectContentType(file("a.AVIF", 1, ""))).toBe("image/avif");
    expect(detectContentType(file("a.jpeg", 1, ""))).toBe("image/jpeg");
    expect(detectContentType(file("a.png", 1, "image/gif"))).toBeNull();
    expect(detectContentType(file("a.svg", 1, "image/svg+xml"))).toBeNull();
    expect(detectContentType(file("a.gif", 1, ""))).toBeNull();
    expect(detectContentType(file("noext", 1, ""))).toBeNull();
  });
});

describe("validateImageFile", () => {
  it("accepts JPEG, PNG, WebP and AVIF up to the limit", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "image/avif"]) expect(validateImageFile(file("x", 1000, type), 5 * MB)).toEqual({ ok: true, contentType: type });
    expect(validateImageFile(file("x.png", 5 * MB, "image/png"), 5 * MB).ok).toBe(true);
  });

  it("refuses SVG/GIF/PDF with a pt-BR reason that names the file", () => {
    for (const [name, type] of [["logo.svg", "image/svg+xml"], ["anim.gif", "image/gif"], ["doc.pdf", "application/pdf"]] as const) {
      const result = validateImageFile(file(name, 1000, type));
      expect(result).toEqual({ ok: false, message: expect.stringContaining(`${name}: formato não aceito`) });
    }
  });

  it("refuses empty and oversized files, quoting both sizes", () => {
    expect(validateImageFile(file("a.png", 0, "image/png"))).toEqual({ ok: false, message: "a.png: o arquivo está vazio." });
    expect(validateImageFile(file("big.jpg", 6 * MB, "image/jpeg"), 5 * MB)).toEqual({ ok: false, message: "big.jpg: a imagem tem 6 MB; o máximo é 5 MB." });
    expect(validateImageFile(file("huge.jpg", API_MAX_UPLOAD_BYTES + 1, "image/jpeg")).ok).toBe(false);
  });
});

describe("planFiles", () => {
  it("accepts what fits in the free slots and explains the rest", () => {
    const plan = planFiles([file("1.jpg", 10, "image/jpeg"), file("2.svg", 10, "image/svg+xml"), file("3.png", 10, "image/png"), file("4.png", 10, "image/png")], 2, 5 * MB);
    expect(plan.accepted.map((entry) => entry.file.name)).toEqual(["1.jpg", "3.png"]);
    expect(plan.rejected).toEqual([expect.stringContaining("2.svg: formato não aceito"), "4.png: limite de imagens atingido."]);
  });

  it("accepts nothing when no slot is free", () => {
    expect(planFiles([file("1.jpg", 10, "image/jpeg")], 0).accepted).toEqual([]);
  });
});

describe("parseUploadTicket", () => {
  const ticket = {
    uploadUrl: "https://abc.supabase.co/storage/v1/object/upload/sign/ponteguai-public/t/s/product/u.jpg?token=xyz",
    method: "PUT",
    headers: { "Content-Type": "image/jpeg", "x-upsert": "false" },
    publicUrl: "https://abc.supabase.co/storage/v1/object/public/ponteguai-public/t/s/product/u.jpg",
    expiresAt: "2026-12-06T14:00:00.000Z",
    maxBytes: 5242880,
  };

  it("accepts the API's shape", () => {
    expect(parseUploadTicket(ticket)).toEqual({ ok: true, ticket });
    expect(parseUploadTicket({ ...ticket, uploadUrl: "http://localhost:3401/v1/dev-uploads/k.png?sig=1", publicUrl: "http://localhost:3401/v1/dev-uploads/k.png" }).ok).toBe(true);
  });

  it("refuses anything that is not what we would PUT to", () => {
    const bad: unknown[] = [
      null,
      "ticket",
      { ...ticket, method: "POST" },
      { ...ticket, uploadUrl: "javascript:alert(1)" },
      { ...ticket, uploadUrl: "https://user:pw@evil.example/x" },
      { ...ticket, publicUrl: "not a url" },
      { ...ticket, headers: { "Content-Type": 5 } },
      { ...ticket, headers: { "Bad Header!": "x" } },
      { ...ticket, headers: { Host: "evil.example" } },
      { ...ticket, headers: { "content-length": "1" } },
      { ...ticket, maxBytes: 0 },
      { ...ticket, maxBytes: 1.5 },
      { ...ticket, expiresAt: "tomorrow-ish" },
      { ...ticket, uploadUrl: undefined },
    ];
    for (const value of bad) expect(parseUploadTicket(value), JSON.stringify(value)).toEqual({ ok: false, message: expect.stringContaining("autorização de envio inválida") });
  });

  it("knows when a ticket expired (with a small safety margin)", () => {
    const now = Date.parse("2026-12-06T13:59:00.000Z");
    expect(isTicketExpired(ticket, now)).toBe(false);
    expect(isTicketExpired(ticket, Date.parse("2026-12-06T13:59:56.000Z"))).toBe(true);
    expect(isTicketExpired(ticket, Date.parse("2026-12-06T14:00:01.000Z"))).toBe(true);
  });
});

describe("uploadsConfigFromEnv / isUploadOriginAllowed", () => {
  it("is enabled in production only when the storage origin is configured", () => {
    expect(uploadsConfigFromEnv({ NODE_ENV: "production" })).toEqual({ enabled: false, storageOrigin: null, isDev: false });
    expect(uploadsConfigFromEnv({ NODE_ENV: "production", NEXT_PUBLIC_STORAGE_ORIGIN: "https://abc.supabase.co/storage/v1" })).toEqual({ enabled: true, storageOrigin: "https://abc.supabase.co", isDev: false });
    expect(uploadsConfigFromEnv({ NODE_ENV: "production", NEXT_PUBLIC_STORAGE_ORIGIN: "not a url" }).enabled).toBe(false);
    expect(uploadsConfigFromEnv({ NODE_ENV: "development" })).toMatchObject({ enabled: true, storageOrigin: null, isDev: true });
  });

  it("only lets the browser PUT to the configured origin (or localhost in development)", () => {
    const prod = { storageOrigin: "https://abc.supabase.co", isDev: false };
    expect(isUploadOriginAllowed("https://abc.supabase.co/storage/v1/object/upload/sign/b/k?token=1", prod)).toBe(true);
    expect(isUploadOriginAllowed("https://evil.example/x", prod)).toBe(false);
    expect(isUploadOriginAllowed("http://abc.supabase.co/x", prod)).toBe(false);
    expect(isUploadOriginAllowed("http://localhost:3401/v1/dev-uploads/k", prod)).toBe(false);
    expect(isUploadOriginAllowed("not a url", prod)).toBe(false);

    const dev = { storageOrigin: null, isDev: true };
    expect(isUploadOriginAllowed("http://localhost:3401/v1/dev-uploads/k", dev)).toBe(true);
    expect(isUploadOriginAllowed("http://127.0.0.1:3401/v1/dev-uploads/k", dev)).toBe(true);
    expect(isUploadOriginAllowed("https://evil.example/x", dev)).toBe(false);
    expect(isUploadOriginAllowed("http://evil.example/x", dev)).toBe(false);
  });
});

describe("image list helpers", () => {
  it("moves images, ignoring moves off the ends", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(moveItem(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
    expect(moveItem(["a"], 5, 1)).toEqual(["a"]);
  });

  it("does not mutate its input", () => {
    const input = ["a", "b"];
    moveItem(input, 0, 1);
    removeAt(input, 0);
    expect(input).toEqual(["a", "b"]);
  });

  it("removes by position", () => {
    expect(removeAt(["a", "b", "c"], 1)).toEqual(["a", "c"]);
    expect(removeAt(["a"], 3)).toEqual(["a"]);
  });

  it("appends uploads up to the maximum without duplicates; a single-image field replaces", () => {
    expect(addUploadedUrl(["a"], "b", 8)).toEqual(["a", "b"]);
    expect(addUploadedUrl(["a"], "a", 8)).toEqual(["a"]);
    expect(addUploadedUrl(["a", "b"], "c", 2)).toEqual(["a", "b"]);
    expect(addUploadedUrl(["old"], "new", 1)).toEqual(["new"]);
    expect(addUploadedUrl([], "new", 1)).toEqual(["new"]);
  });

  it("picks the first active store for upload tickets, else the first, else none", () => {
    expect(pickUploadStoreId([])).toBeNull();
    expect(pickUploadStoreId([{ id: "1", status: "suspended" }, { id: "2", status: "active" }])).toBe("2");
    expect(pickUploadStoreId([{ id: "1", status: "suspended" }])).toBe("1");
  });
});
