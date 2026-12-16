// Fotos de portada y avatar: se reducen en el navegador antes de subirlas. Un JPEG de móvil
// de 2 MiB queda en ~100-200 KB, así que la subida y cada visualización posterior son rápidas.
// Si el navegador no puede decodificar o recodificar, se sube el archivo original.
const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality));

export function fitWithin(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function shrinkImage(file: File, maxSide: number, quality = 0.82): Promise<File> {
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const size = fitWithin(bitmap.width, bitmap.height, maxSide);
    const canvas = document.createElement("canvas");
    canvas.width = size.width; canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) { bitmap.close(); return file; }
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();
    let blob = await encode(canvas, "image/webp", quality);
    // Safari antiguo no codifica WebP y devuelve PNG: se usa JPEG.
    if (!blob || blob.type !== "image/webp") blob = await encode(canvas, "image/jpeg", quality);
    if (!blob || blob.size >= file.size || !["image/webp", "image/jpeg"].includes(blob.type)) return file;
    const name = file.name.replace(/\.[^.]*$/, "") + (blob.type === "image/webp" ? ".webp" : ".jpg");
    return new File([blob], name, { type: blob.type });
  } catch { return file; }
}
