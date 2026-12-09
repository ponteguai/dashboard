import {
  COMPRESSION_ATTEMPTS,
  MAX_SOURCE_PIXELS,
  dataUrlBytes,
  formatKb,
  judgeAttempt,
  payloadBytes,
  scaledSize,
  type CompressionAttempt,
} from "./image-resize";

export interface DecodedImage {
  width: number;
  height: number;
}

/** The thin browser-only surface (canvas, `createImageBitmap`): everything else about preparing an image is pure and tested. */
export interface ImageCodec<D extends DecodedImage = DecodedImage> {
  /** Decodes the file applying its EXIF orientation. Rejects when the browser cannot read it. */
  decode(file: Blob): Promise<D>;
  /** Draws the image at `width` x `height` over a white background and returns a JPEG data URL (re-encoding drops EXIF and other metadata). */
  encodeJpeg(image: D, width: number, height: number, quality: number): string | Promise<string>;
  release(image: D): void;
}

export interface PreparedImageData {
  /** `data:image/jpeg;base64,...`. Never logged. */
  dataUrl: string;
  /** Decoded size of the JPEG. */
  bytes: number;
  width: number;
  height: number;
  quality: number;
  attempts: number;
}

export type PrepareFailure = "decode" | "dimensions" | "encode" | "too-large";

export class ImagePrepareError extends Error {
  readonly reason: PrepareFailure;

  constructor(reason: PrepareFailure) {
    super(reason);
    this.name = "ImagePrepareError";
    this.reason = reason;
  }
}

/** pt-BR text for a failed preparation. */
export function prepareFailureMessage(reason: PrepareFailure, name: string, budgetBytes?: number): string {
  switch (reason) {
    case "decode":
      return `${name}: não foi possível abrir esta imagem. O arquivo pode estar corrompido ou em um formato que o navegador não lê. Tente salvar como JPEG ou PNG.`;
    case "dimensions":
      return `${name}: as dimensões da imagem são grandes demais. Use uma versão menor.`;
    case "encode":
      return `${name}: seu navegador não conseguiu reduzir esta imagem. Tente outra imagem ou outro navegador.`;
    case "too-large":
      return `${name}: mesmo reduzida, a imagem não cabe no limite${budgetBytes ? ` (${formatKb(budgetBytes)})` : ""} do envio. Escolha uma imagem mais simples ou menor, ou remova outra imagem antes.`;
  }
}

/**
 * Downscales and re-encodes an image as JPEG, walking the compression ladder until the data URL fits `budgetBytes`.
 * Throws `ImagePrepareError`; always releases the decoded image.
 */
export async function prepareImage<D extends DecodedImage>(file: Blob, codec: ImageCodec<D>, budgetBytes: number, ladder: readonly CompressionAttempt[] = COMPRESSION_ATTEMPTS): Promise<PreparedImageData> {
  let decoded: D;
  try {
    decoded = await codec.decode(file);
  } catch {
    throw new ImagePrepareError("decode");
  }
  try {
    if (!(decoded.width > 0) || !(decoded.height > 0)) throw new ImagePrepareError("decode");
    if (decoded.width * decoded.height > MAX_SOURCE_PIXELS) throw new ImagePrepareError("dimensions");

    let tried = 0;
    for (const attempt of ladder) {
      const size = scaledSize(decoded.width, decoded.height, attempt.maxSide);
      let dataUrl: string;
      try {
        dataUrl = await codec.encodeJpeg(decoded, size.width, size.height, attempt.quality);
      } catch {
        throw new ImagePrepareError("encode");
      }
      // A browser that cannot encode JPEG on a canvas silently answers PNG: refuse it, it would blow the budget
      if (!dataUrl.startsWith("data:image/jpeg;base64,")) throw new ImagePrepareError("encode");
      tried += 1;
      if (judgeAttempt(payloadBytes(dataUrl), budgetBytes) === "accept") {
        return { dataUrl, bytes: dataUrlBytes(dataUrl), width: size.width, height: size.height, quality: attempt.quality, attempts: tried };
      }
    }
    throw new ImagePrepareError("too-large");
  } finally {
    codec.release(decoded);
  }
}
