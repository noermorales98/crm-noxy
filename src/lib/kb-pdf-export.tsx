"use client";

import {
  DEFAULT_PDF_EXPORT_OPTIONS,
  resolvePdfExportTheme,
  type KbPdfExportOptions,
} from "@/src/lib/kb-pdf-export-options";
import { kbImageUrls } from "@/src/lib/kb-pdf-markdown";
import { renderVectorPagesToPdf, type KbPdfImages } from "@/src/lib/kb-pdf-vector";
import { DEFAULT_MARKDOWN_THEME } from "@/src/lib/kb-markdown-themes";

export type KbPdfPage = {
  title: string;
  content: string;
  markdownTheme: string;
};

function downloadPdfBlob(doc: import("jspdf").jsPDF, filename: string) {
  const name = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const MAX_SIDE = 1600;
/** Las imágenes de esas páginas, listas para dibujar. La que no se pueda leer (una web que no lo permite) sale como texto. */
async function loadImages(pages: KbPdfPage[]): Promise<KbPdfImages> {
  const images: KbPdfImages = new Map();
  const urls = [...new Set(pages.flatMap((page) => kbImageUrls(page.content)))];
  const load = async (url: string) => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000), ...(url.startsWith("/") ? {} : { credentials: "omit" as const }) });
      if (!res.ok) return;
      const blob = await res.blob();
      const picture = await createImageBitmap(blob);
      const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const photo = blob.type === "image/jpeg";
      images.set(url, { data: canvas.toDataURL(photo ? "image/jpeg" : "image/png", 0.85), format: photo ? "JPEG" : "PNG", width: picture.width, height: picture.height });
      picture.close();
    } catch {
      // Se queda como texto.
    }
  };
  // De cuatro en cuatro: una carpeta entera puede traer muchas.
  for (let i = 0; i < urls.length; i += 4) await Promise.all(urls.slice(i, i + 4).map(load));
  return images;
}

export async function renderPagesToPdf(
  pages: KbPdfPage[],
  filename: string,
  options: KbPdfExportOptions = DEFAULT_PDF_EXPORT_OPTIONS
): Promise<void> {
  if (pages.length === 0) {
    throw new Error("No hay páginas para exportar");
  }

  const theme = resolvePdfExportTheme(options);
  const { jsPDF } = await import("jspdf");

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "letter",
    compress: true,
  });

  renderVectorPagesToPdf(
    doc,
    pages.map((p) => ({ title: p.title, content: p.content })),
    theme,
    await loadImages(pages)
  );

  downloadPdfBlob(doc, filename);
}

export async function fetchPagesForExport(ids: string[]): Promise<KbPdfPage[]> {
  const results = await Promise.all(
    ids.map(async (id) => {
      const res = await fetch(`/api/kb/${id}`);
      if (!res.ok) throw new Error(`No se pudo cargar la página ${id}`);
      const data = await res.json();
      if (data.isFolder) return null;
      return {
        title: data.title || "Sin título",
        content: data.content || "",
        markdownTheme: data.markdownTheme || DEFAULT_MARKDOWN_THEME,
      } satisfies KbPdfPage;
    })
  );

  return results.filter((p): p is KbPdfPage => p !== null);
}

export type { KbPdfExportOptions } from "@/src/lib/kb-pdf-export-options";
