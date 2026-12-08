/**
 * Preparación de fotos en el navegador antes de subirlas desde el panel:
 *  1. Valida tipo (JPG/PNG/WebP) y tamaño máximo (src/config/admin.ts).
 *  2. Reduce al lado máximo configurado y recodifica (WebP; JPEG si el
 *     navegador no sabe WebP). Así las subidas son livianas y se eliminan los
 *     metadatos EXIF (ubicación GPS, modelo de cámara…).
 * PHP vuelve a validar todo en el servidor: esto es comodidad, no seguridad.
 */
import { adminConfig } from "@/config/admin";

const cfg = adminConfig.images;

export type ImageCheck = { ok: true } | { ok: false; reason: "type" | "size" | "invalid" };

export function checkImageFile(file: File): ImageCheck {
  if (!(cfg.types as readonly string[]).includes(file.type)) return { ok: false, reason: "type" };
  if (file.size > cfg.maxMB * 1024 * 1024) return { ok: false, reason: "size" };
  return { ok: true };
}

/**
 * ¿El navegador puede decodificarla como imagen? Detecta archivos renombrados
 * (p. ej. un texto o un script con extensión .jpg), que el tipo declarado no revela.
 */
export async function canDecode(file: File): Promise<boolean> {
  try {
    const bmp = await createImageBitmap(file);
    const ok = bmp.width > 0 && bmp.height > 0;
    bmp.close();
    return ok;
  } catch {
    return false;
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Devuelve la foto reducida y recodificada (o la original si algo falla). */
export async function prepareImage(file: File, maxSide: number = cfg.maxSide, quality: number = cfg.quality): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    let blob = await toBlob(canvas, "image/webp", quality);
    // Safari antiguo devuelve PNG al pedir WebP: en ese caso se usa JPEG.
    if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", quality);
    return blob ?? file;
  } catch {
    return file;
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
