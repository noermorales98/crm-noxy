"use client";
// Preparación de imágenes en el navegador para el PDF: logos reducidos y portadas recortadas tipo «cover». Sin red externa:
// las portadas se piden a la ruta del CRM (/api/social/metrics/thumbnail/:id).
import type { PdfImage } from "@/src/lib/video-report-pdf";

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("imagen no disponible"));
    img.src = src;
  });
}

/** Archivo subido → PNG reducido (lado mayor ≤ 480 px), listo para guardar y para el PDF. */
export async function fileToLogo(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Usa una imagen PNG, JPG o WEBP.");
  if (file.size > 8 * 1024 * 1024) throw new Error("La imagen pesa más de 8 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = await load(url);
    const s = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * s));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * s));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Logo guardado (data URL) → imagen del PDF con sus medidas. */
export async function logoForPdf(dataUrl: string | null): Promise<PdfImage | null> {
  if (!dataUrl) return null;
  try {
    const img = await load(dataUrl);
    return { data: dataUrl, w: img.naturalWidth, h: img.naturalHeight, format: dataUrl.startsWith("data:image/jpeg") ? "JPEG" : "PNG" };
  } catch {
    return null;
  }
}

/** Portada de una publicación medida, recortada a la proporción de la tarjeta (4:5) como JPEG ligero. Null si ya no existe. */
export async function coverForPdf(metricId: string | null | undefined): Promise<PdfImage | null> {
  if (!metricId) return null;
  try {
    const res = await fetch(`/api/social/metrics/thumbnail/${encodeURIComponent(metricId)}`);
    if (!res.ok) return null;
    const url = URL.createObjectURL(await res.blob());
    try {
      const img = await load(url);
      const W = 400, H = 500;
      const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, (W - img.naturalWidth * s) / 2, (H - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
      return { data: canvas.toDataURL("image/jpeg", 0.82), w: W, h: H, format: "JPEG" };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

const svgUri = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

/** SVG → PNG (el PDF no admite SVG). `w`×`h` en píxeles. */
export async function svgToPng(svg: string, w: number, h: number): Promise<PdfImage> {
  const img = await load(svgUri(svg));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
  return { data: canvas.toDataURL("image/png"), w, h, format: "PNG" };
}

/** Marca del cliente sin imagen: un círculo del color de acento con sus iniciales o un icono. */
export async function markPng(kind: { initials: string } | { iconSvg: string }, bg: string, fg: string): Promise<PdfImage> {
  const S = 360;
  const canvas = document.createElement("canvas");
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); ctx.fill();
  if ("initials" in kind) {
    ctx.fillStyle = fg;
    ctx.font = `600 ${S * 0.38}px Helvetica, Arial, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(kind.initials, S / 2, S / 2 + S * 0.02);
  } else {
    const icon = await load(svgUri(kind.iconSvg));
    ctx.drawImage(icon, S * 0.24, S * 0.24, S * 0.52, S * 0.52);
  }
  return { data: canvas.toDataURL("image/png"), w: S, h: S, format: "PNG" };
}

/**
 * Logo desde un enlace. Se lee en el navegador (sin pasar por el servidor): funciona si el sitio permite usar su imagen
 * (CORS). Si no, se avisa para descargarla y subirla.
 */
export async function urlToLogo(url: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.referrerPolicy = "no-referrer";
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("No se pudo abrir esa imagen. Revisa que el enlace sea directo a una imagen (.png, .jpg)."));
    i.src = url.trim();
  });
  const s = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * s));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * s));
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  try {
    return canvas.toDataURL("image/png");
  } catch {
    throw new Error("Ese sitio no permite usar su imagen desde otra página. Descárgala y súbela con «Subir imagen».");
  }
}
