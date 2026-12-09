import type { DecodedImage, ImageCodec } from "@/lib/domain/image-prepare";

interface BrowserImage extends DecodedImage {
  source: CanvasImageSource;
  dispose: () => void;
}

/** Browser implementation of `ImageCodec`: `createImageBitmap` (EXIF-aware) with an `<img>` fallback, and a canvas encoder. */
export const canvasCodec: ImageCodec<BrowserImage> = {
  async decode(file) {
    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
        return { source: bitmap, width: bitmap.width, height: bitmap.height, dispose: () => bitmap.close() };
      } catch {
        // fall through to the <img> decoder
      }
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.decoding = "async";
      image.src = url;
      await image.decode();
      return { source: image, width: image.naturalWidth, height: image.naturalHeight, dispose: () => URL.revokeObjectURL(url) };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  },

  encodeJpeg(image, width, height, quality) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas unavailable");
    // JPEG has no alpha: flatten transparency over white
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image.source, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  },

  release(image) {
    image.dispose();
  },
};
