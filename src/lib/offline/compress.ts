/**
 * Client-side compression before anything leaves the phone: long edge 1280 px, WebP 0.8 (~150-250 KB).
 * Some Safari versions cannot encode WebP and silently return a PNG; the blob type is checked and JPEG 0.8 used instead.
 */
export const MAX_EDGE = 1280;

/** Target size keeping the ratio; never upscales. Pure. */
export function fitWithin(width: number, height: number, max = MAX_EDGE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export type Compressed = { blob: Blob; ext: "webp" | "jpg"; mediaType: "image/webp" | "image/jpeg" };

async function decode(file: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

export async function compressPhoto(file: Blob): Promise<Compressed> {
  const image = await decode(file);
  const { width, height } = fitWithin(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible sur ce navigateur.");
  ctx.drawImage(image, 0, 0, width, height);
  if ("close" in image && typeof image.close === "function") image.close();

  const webp = await toBlob(canvas, "image/webp", 0.8);
  if (webp && webp.type === "image/webp") return { blob: webp, ext: "webp", mediaType: "image/webp" };
  const jpeg = await toBlob(canvas, "image/jpeg", 0.8);
  if (!jpeg) throw new Error("Compression impossible.");
  return { blob: jpeg, ext: "jpg", mediaType: "image/jpeg" };
}
