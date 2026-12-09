import { describe, expect, it } from "vitest";
import {
  ACCEPTED_TYPES,
  COMPRESSION_ATTEMPTS,
  MAX_IMAGES,
  MAX_IMAGE_BYTES,
  MAX_SIDE,
  MAX_SOURCE_BYTES,
  REQUEST_BUDGET_BYTES,
  base64Length,
  checkImageFile,
  dataUrlBytes,
  effectiveImageType,
  formatKb,
  imageBudget,
  isAcceptedImageType,
  isHeicFile,
  judgeAttempt,
  payloadBytes,
  scaledSize,
} from "./image-resize";

describe("scaledSize (target dimensions)", () => {
  it("fits the longest side into 1600 keeping the aspect ratio", () => {
    expect(MAX_SIDE).toBe(1600);
    expect(scaledSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSize(3000, 4000)).toEqual({ width: 1200, height: 1600 });
    expect(scaledSize(1920, 1080)).toEqual({ width: 1600, height: 900 });
  });

  it("never upscales and never returns 0", () => {
    expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(scaledSize(10_000, 1)).toEqual({ width: 1600, height: 1 });
    expect(scaledSize(0, 0)).toEqual({ width: 1, height: 1 });
    expect(scaledSize(Number.NaN, 10)).toEqual({ width: 1, height: 1 });
    expect(scaledSize(1000, 500, 640)).toEqual({ width: 640, height: 320 });
  });
});

describe("size estimates", () => {
  it("dataUrlBytes measures the decoded payload of a data URL", () => {
    expect(dataUrlBytes(`data:image/png;base64,${Buffer.from("hello world!").toString("base64")}`)).toBe(12);
    expect(dataUrlBytes(`data:image/jpeg;base64,${Buffer.from("ab").toString("base64")}`)).toBe(2);
    expect(dataUrlBytes(`data:image/jpeg;base64,${Buffer.from("a").toString("base64")}`)).toBe(1);
    expect(dataUrlBytes("data:image/png;base64,")).toBe(0);
    expect(dataUrlBytes(Buffer.from("abc").toString("base64"))).toBe(3);
  });

  it("matches the real byte length of a larger buffer, and base64Length predicts the text length", () => {
    const bytes = Buffer.alloc(123_457, 7);
    const encoded = bytes.toString("base64");
    expect(dataUrlBytes(`data:image/jpeg;base64,${encoded}`)).toBe(bytes.length);
    expect(base64Length(bytes.length)).toBe(encoded.length);
    expect(base64Length(0)).toBe(0);
    expect(base64Length(-5)).toBe(0);
  });

  it("payloadBytes is what the data URL adds to the request body", () => {
    const url = `data:image/jpeg;base64,${Buffer.alloc(300).toString("base64")}`;
    expect(payloadBytes(url)).toBe(url.length);
  });
});

describe("request budget", () => {
  it("stays under the Vercel 4.5 MB and the 4 MB Server Action limits", () => {
    expect(REQUEST_BUDGET_BYTES).toBe(3_500_000);
    expect(REQUEST_BUDGET_BYTES).toBeLessThan(4 * 1024 * 1024);
  });

  it("splits what is left among the free slots, capped by the API's per-image limit", () => {
    expect(imageBudget(0, 0)).toBe(Math.floor(REQUEST_BUDGET_BYTES / 3));
    expect(imageBudget(1_000_000, 1)).toBe(1_250_000);
    expect(imageBudget(2_000_000, 2)).toBe(1_500_000);
    // a lone slot with the whole request free would exceed the API limit: capped at 1.5 MB decoded (base64 + data URL prefix)
    expect(imageBudget(0, 2)).toBe(base64Length(MAX_IMAGE_BYTES) + "data:image/jpeg;base64,".length);
    expect(imageBudget(REQUEST_BUDGET_BYTES + 1, 1)).toBe(0);
  });

  it("images added one by one never exceed the request budget, even when each one uses its whole share", () => {
    let kept = 0;
    for (let count = 0; count < MAX_IMAGES; count += 1) kept += imageBudget(kept, count);
    expect(kept).toBeLessThanOrEqual(REQUEST_BUDGET_BYTES);
  });
});

describe("compression ladder", () => {
  it("is finite, starts at 1600 px / q0.85 and only gets smaller or lighter", () => {
    expect(COMPRESSION_ATTEMPTS.length).toBeGreaterThan(0);
    expect(COMPRESSION_ATTEMPTS.length).toBeLessThanOrEqual(12);
    expect(COMPRESSION_ATTEMPTS[0]).toEqual({ maxSide: 1600, quality: 0.85 });
    for (let i = 1; i < COMPRESSION_ATTEMPTS.length; i += 1) {
      const [previous, current] = [COMPRESSION_ATTEMPTS[i - 1]!, COMPRESSION_ATTEMPTS[i]!];
      expect(current.maxSide).toBeLessThanOrEqual(previous.maxSide);
      if (current.maxSide === previous.maxSide) expect(current.quality).toBeLessThan(previous.quality);
    }
    expect(COMPRESSION_ATTEMPTS.every((attempt) => attempt.quality > 0 && attempt.quality < 1)).toBe(true);
  });

  it("accepts an attempt as soon as it fits the budget", () => {
    expect(judgeAttempt(1_000, 1_000)).toBe("accept");
    expect(judgeAttempt(1_001, 1_000)).toBe("retry");
  });
});

describe("checkImageFile", () => {
  it("accepts png/jpeg/webp and rejects other types", () => {
    expect([...ACCEPTED_TYPES]).toEqual(["image/png", "image/jpeg", "image/webp"]);
    expect(isAcceptedImageType("image/gif")).toBe(false);
    expect(checkImageFile({ type: "image/png", size: 1000, name: "a.png" }, 0)).toEqual({ ok: true });
    expect(checkImageFile({ type: "application/pdf", size: 1000, name: "a.pdf" }, 0)).toEqual({ ok: false, message: "a.pdf: envie imagens PNG, JPEG ou WebP." });
    expect(checkImageFile({ type: "image/svg+xml", size: 1000, name: "a.svg" }, 0).ok).toBe(false);
  });

  it("reads the type from the extension when the system reports none (pasted or dragged files)", () => {
    expect(effectiveImageType({ type: "", name: "print.JPG" })).toBe("image/jpeg");
    expect(effectiveImageType({ type: "", name: "README" })).toBe("");
    expect(effectiveImageType({ type: "image/webp", name: "x.png" })).toBe("image/webp");
    expect(checkImageFile({ type: "", size: 1000, name: "foto.jpeg" }, 0)).toEqual({ ok: true });
    expect(checkImageFile({ type: "", size: 1000, name: "foto.bin" }, 0).ok).toBe(false);
  });

  it("explains HEIC/HEIF instead of the generic format message", () => {
    expect(isHeicFile({ type: "image/heic", name: "a.jpg" })).toBe(true);
    expect(isHeicFile({ type: "", name: "IMG_0001.HEIC" })).toBe(true);
    expect(isHeicFile({ type: "image/jpeg", name: "a.jpg" })).toBe(false);
    const result = checkImageFile({ type: "image/heic", size: 2_000_000, name: "IMG_0001.heic" }, 0);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/IMG_0001\.heic: o formato HEIC\/HEIF.*Converta para JPEG ou PNG/);
  });

  it("limits the count to 3, empty files and the raw size to 20 MB", () => {
    expect(MAX_SOURCE_BYTES).toBe(20_000_000);
    expect(checkImageFile({ type: "image/png", size: 1000 }, 3)).toEqual({ ok: false, message: "Envie no máximo 3 imagens." });
    expect(checkImageFile({ type: "image/png", size: 0, name: "vazio.png" }, 0)).toEqual({ ok: false, message: "vazio.png: o arquivo está vazio." });
    expect(checkImageFile({ type: "image/jpeg", size: MAX_SOURCE_BYTES, name: "limite.jpg" }, 0).ok).toBe(true);
    const huge = checkImageFile({ type: "image/jpeg", size: 25_000_000, name: "big.jpg" }, 0);
    expect(huge).toEqual({ ok: false, message: "big.jpg: a imagem tem 25,0 MB e o limite é 20 MB. Use uma imagem menor." });
  });
});

describe("formatKb", () => {
  it("shows KB below 1 MB and MB with a comma above", () => {
    expect(formatKb(400_000)).toBe("400 KB");
    expect(formatKb(1)).toBe("1 KB");
    expect(formatKb(1_500_000)).toBe("1,5 MB");
  });
});
