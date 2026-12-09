import { describe, expect, it } from "vitest";
import { ImagePrepareError, prepareFailureMessage, prepareImage, type DecodedImage, type ImageCodec } from "./image-prepare";
import { COMPRESSION_ATTEMPTS, MAX_SOURCE_PIXELS, REQUEST_BUDGET_BYTES, imageBudget, payloadBytes } from "./image-resize";

interface FakeImage extends DecodedImage {
  released: boolean;
}

/** A codec whose output size is a function of (width, height, quality): no canvas needed. */
function fakeCodec(options: { width: number; height: number; bytesFor?: (width: number, height: number, quality: number) => number; decodeFails?: boolean; mime?: string; encodeFails?: boolean }) {
  const calls: Array<{ width: number; height: number; quality: number }> = [];
  const images: FakeImage[] = [];
  const codec: ImageCodec<FakeImage> = {
    decode() {
      if (options.decodeFails) return Promise.reject(new Error("bad image"));
      const image = { width: options.width, height: options.height, released: false };
      images.push(image);
      return Promise.resolve(image);
    },
    encodeJpeg(_image, width, height, quality) {
      if (options.encodeFails) throw new Error("no canvas");
      calls.push({ width, height, quality });
      const bytes = options.bytesFor ? options.bytesFor(width, height, quality) : width * height * quality * 0.1;
      return `data:${options.mime ?? "image/jpeg"};base64,${Buffer.alloc(Math.max(1, Math.round(bytes))).toString("base64")}`;
    },
    release(image) {
      image.released = true;
    },
  };
  return { codec, calls, images };
}

const file = new Blob(["x"]);

describe("prepareImage", () => {
  it("stops at the first attempt that fits and reports the final size", async () => {
    const { codec, calls } = fakeCodec({ width: 4000, height: 3000, bytesFor: () => 200_000 });
    const result = await prepareImage(file, codec, imageBudget(0, 0));
    expect(calls).toEqual([{ width: 1600, height: 1200, quality: 0.85 }]);
    expect(result).toMatchObject({ width: 1600, height: 1200, quality: 0.85, attempts: 1, bytes: 200_000 });
    expect(result.dataUrl.startsWith("data:image/jpeg;base64,")).toBe(true);
  });

  it("walks down the ladder (quality, then size) until the payload fits the budget", async () => {
    // 1600 px: 3 MB of JPEG regardless of quality; 1280 px: 1.2 MB at q0.7 and 0.6 MB at q0.55
    const { codec, calls } = fakeCodec({
      width: 4000,
      height: 3000,
      bytesFor: (width, _height, quality) => (width === 1600 ? 3_000_000 : width === 1280 ? (quality >= 0.7 ? 1_200_000 : 600_000) : 100_000),
    });
    const result = await prepareImage(file, codec, 900_000);
    expect(result.quality).toBe(0.55);
    expect(result.width).toBe(1280);
    expect(calls.length).toBe(5);
    expect(result.attempts).toBe(5);
    expect(payloadBytes(result.dataUrl)).toBeLessThanOrEqual(900_000);
  });

  it("never upscales a small image and keeps the aspect ratio of a big one", async () => {
    const small = fakeCodec({ width: 300, height: 200, bytesFor: () => 1000 });
    expect(await prepareImage(file, small.codec, 100_000)).toMatchObject({ width: 300, height: 200 });
    const portrait = fakeCodec({ width: 3000, height: 6000, bytesFor: () => 1000 });
    expect(await prepareImage(file, portrait.codec, 100_000)).toMatchObject({ width: 800, height: 1600 });
  });

  it("terminates with too-large after exactly one try per rung when nothing fits", async () => {
    const { codec, calls, images } = fakeCodec({ width: 4000, height: 3000, bytesFor: () => 5_000_000 });
    await expect(prepareImage(file, codec, REQUEST_BUDGET_BYTES)).rejects.toMatchObject({ reason: "too-large" });
    expect(calls).toHaveLength(COMPRESSION_ATTEMPTS.length);
    expect(images[0]!.released).toBe(true);
  });

  it("maps decoding problems (corrupt file, zero size, pixel bomb) and releases the image", async () => {
    await expect(prepareImage(file, fakeCodec({ width: 10, height: 10, decodeFails: true }).codec, 1000)).rejects.toMatchObject({ reason: "decode" });
    const empty = fakeCodec({ width: 0, height: 0 });
    await expect(prepareImage(file, empty.codec, 1000)).rejects.toBeInstanceOf(ImagePrepareError);
    expect(empty.images[0]!.released).toBe(true);
    const bomb = fakeCodec({ width: 20_000, height: Math.ceil(MAX_SOURCE_PIXELS / 20_000) + 1 });
    await expect(prepareImage(file, bomb.codec, 1_000_000)).rejects.toMatchObject({ reason: "dimensions" });
    expect(bomb.calls).toHaveLength(0);
  });

  it("refuses an encoder that did not produce a JPEG (e.g. a canvas that answers PNG) or that throws", async () => {
    await expect(prepareImage(file, fakeCodec({ width: 100, height: 100, mime: "image/png" }).codec, 1_000_000)).rejects.toMatchObject({ reason: "encode" });
    await expect(prepareImage(file, fakeCodec({ width: 100, height: 100, encodeFails: true }).codec, 1_000_000)).rejects.toMatchObject({ reason: "encode" });
  });

  it("an empty ladder cannot loop: it is refused", async () => {
    await expect(prepareImage(file, fakeCodec({ width: 10, height: 10 }).codec, 1_000_000, [])).rejects.toMatchObject({ reason: "too-large" });
  });
});

describe("prepareFailureMessage", () => {
  it("has a pt-BR message per failure, naming the file", () => {
    expect(prepareFailureMessage("decode", "a.png")).toMatch(/^a\.png: não foi possível abrir esta imagem/);
    expect(prepareFailureMessage("dimensions", "a.png")).toMatch(/dimensões/);
    expect(prepareFailureMessage("encode", "a.png")).toMatch(/navegador/);
    expect(prepareFailureMessage("too-large", "a.png", 1_166_666)).toMatch(/não cabe no limite \(1,2 MB\) do envio/);
    expect(prepareFailureMessage("too-large", "a.png")).not.toMatch(/\(/);
  });
});
