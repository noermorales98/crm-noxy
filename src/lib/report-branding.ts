// Marca del reporte PDF: paleta, nombre de la agencia y logos. Puro: validación y colores, sin navegador.
// Se guarda en este navegador (localStorage); los logos llegan ya reducidos (PNG o JPEG pequeños, en data URL).

export type Palette = { id: string; name: string; primary: string; accent: string; ink: string };
export const PALETTES: Palette[] = [
  { id: "noxy", name: "Noxy Índigo", primary: "#3545D6", accent: "#C8FE37", ink: "#0B0B18" },
  { id: "elegante", name: "Elegante", primary: "#111827", accent: "#C9A227", ink: "#111827" },
  { id: "oceano", name: "Océano", primary: "#0E7490", accent: "#5EEAD4", ink: "#0F172A" },
  { id: "coral", name: "Coral", primary: "#E11D48", accent: "#FDBA74", ink: "#1F1720" },
  { id: "bosque", name: "Bosque", primary: "#166534", accent: "#BEF264", ink: "#0F1F14" },
  { id: "lavanda", name: "Lavanda", primary: "#7C3AED", accent: "#F0ABFC", ink: "#1E1033" },
];

// @ts-expect-error Node runner requires an explicit extension.
import { BG_PATTERNS, COVER_TEMPLATES, type BgPattern, type CoverTemplate } from "./report-cover.ts";

/** De dónde sale el logo de tu empresa: el de Noxy configurado en Cotizaciones, uno subido aquí, o ninguno. */
export type AgencyLogoMode = "noxy" | "custom" | "none";
export type Branding = {
  paletteId: string; primary: string; accent: string; ink: string;
  agencyName: string; agencyLogoMode: AgencyLogoMode; agencyLogo: string | null;
  /** Color del isotipo de Noxy: «auto» = claro u oscuro según el fondo de la portada. */
  noxyColor: string;
  template: CoverTemplate;
  pattern: BgPattern;
  /** «primary», «accent» o un color hex. */
  patternColor: string;
  /** 0 a 0,6. */
  patternOpacity: number;
};
export const DEFAULT_BRANDING: Branding = {
  paletteId: "noxy", primary: "#3545D6", accent: "#C8FE37", ink: "#0B0B18",
  agencyName: "Noxy Digital", agencyLogoMode: "noxy", agencyLogo: null, noxyColor: "auto",
  template: "clasica", pattern: "circulos", patternColor: "primary", patternOpacity: 0.08,
};
export const BRANDING_KEY = "noxy.reporte.marca";
export const clientLogoKey = (clientId: string) => `noxy.reporte.logo.${clientId}`;

const HEX = /^#[0-9a-f]{6}$/i;
/** Logo aceptable: imagen PNG, JPEG o WEBP en data URL, de menos de ~500 KB. */
export const MAX_LOGO_CHARS = 700_000;
export function isLogo(v: unknown): v is string {
  return typeof v === "string" && v.length <= MAX_LOGO_CHARS && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
}

/** Lee la marca guardada; cualquier campo inválido vuelve al valor por defecto. */
export function parseBranding(raw: string | null): Branding {
  if (!raw) return { ...DEFAULT_BRANDING };
  try {
    const d = JSON.parse(raw) as Partial<Branding>;
    return {
      paletteId: typeof d.paletteId === "string" ? d.paletteId.slice(0, 20) : DEFAULT_BRANDING.paletteId,
      primary: typeof d.primary === "string" && HEX.test(d.primary) ? d.primary : DEFAULT_BRANDING.primary,
      accent: typeof d.accent === "string" && HEX.test(d.accent) ? d.accent : DEFAULT_BRANDING.accent,
      ink: typeof d.ink === "string" && HEX.test(d.ink) ? d.ink : DEFAULT_BRANDING.ink,
      agencyName: typeof d.agencyName === "string" ? d.agencyName.slice(0, 60) : DEFAULT_BRANDING.agencyName,
      agencyLogo: isLogo(d.agencyLogo) ? d.agencyLogo : null,
      // Antes de existir el modo, un logo subido significaba «custom».
      agencyLogoMode: d.agencyLogoMode === "noxy" || d.agencyLogoMode === "custom" || d.agencyLogoMode === "none" ? d.agencyLogoMode : isLogo(d.agencyLogo) ? "custom" : DEFAULT_BRANDING.agencyLogoMode,
      noxyColor: d.noxyColor === "auto" || (typeof d.noxyColor === "string" && HEX.test(d.noxyColor)) ? d.noxyColor : "auto",
      template: COVER_TEMPLATES.some((t: { id: string }) => t.id === d.template) ? (d.template as CoverTemplate) : DEFAULT_BRANDING.template,
      pattern: BG_PATTERNS.some((p: { id: string }) => p.id === d.pattern) ? (d.pattern as BgPattern) : DEFAULT_BRANDING.pattern,
      patternColor: d.patternColor === "primary" || d.patternColor === "accent" || (typeof d.patternColor === "string" && HEX.test(d.patternColor)) ? d.patternColor : DEFAULT_BRANDING.patternColor,
      patternOpacity: typeof d.patternOpacity === "number" && Number.isFinite(d.patternOpacity) ? Math.min(0.6, Math.max(0, d.patternOpacity)) : DEFAULT_BRANDING.patternOpacity,
    };
  } catch {
    return { ...DEFAULT_BRANDING };
  }
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = HEX.test(hex) ? hex.slice(1) : "000000";
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Texto legible sobre un fondo: blanco u Obsidiana, el que dé más contraste. */
export function textOn(bg: string): "#FFFFFF" | "#0B0B18" {
  const l = luminance(bg);
  return (1.05 / (l + 0.05)) >= ((l + 0.05) / (luminance("#0B0B18") + 0.05)) ? "#FFFFFF" : "#0B0B18";
}

/** Mezcla un color con blanco (0 = color, 1 = blanco): fondos suaves de la paleta. */
export function tint(hex: string, amount: number): [number, number, number] {
  return hexToRgb(hex).map((c) => Math.round(c + (255 - c) * amount)) as [number, number, number];
}

/** Iniciales para el «logo» del cliente cuando no hay imagen. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/** Color real de los gráficos de fondo. */
export const patternHex = (b: Branding) => (b.patternColor === "primary" ? b.primary : b.patternColor === "accent" ? b.accent : b.patternColor);

/** Iconos para el cliente sin logo (nombres de Hugeicons, con su nombre en español). */
export const CLIENT_ICONS: { id: string; name: string }[] = [
  { id: "Store01Icon", name: "Tienda" }, { id: "Coffee02Icon", name: "Café" }, { id: "Restaurant01Icon", name: "Restaurante" },
  { id: "Pizza01Icon", name: "Comida" }, { id: "Dumbbell01Icon", name: "Gimnasio" }, { id: "Hospital01Icon", name: "Salud" },
  { id: "Scissor01Icon", name: "Estética" }, { id: "Diamond01Icon", name: "Lujo" }, { id: "ShoppingBag01Icon", name: "Moda" },
  { id: "Home01Icon", name: "Hogar" }, { id: "Building03Icon", name: "Inmobiliaria" }, { id: "Briefcase01Icon", name: "Negocios" },
  { id: "Mortarboard01Icon", name: "Educación" }, { id: "Book01Icon", name: "Libros" }, { id: "Camera01Icon", name: "Fotografía" },
  { id: "MusicNote01Icon", name: "Música" }, { id: "Mic01Icon", name: "Podcast" }, { id: "PaintBoardIcon", name: "Arte" },
  { id: "Leaf01Icon", name: "Natural" }, { id: "Plant01Icon", name: "Plantas" }, { id: "Car01Icon", name: "Autos" },
  { id: "Baby01Icon", name: "Bebés" }, { id: "Rocket01Icon", name: "Tecnología" }, { id: "FavouriteIcon", name: "Corazón" },
  { id: "StarIcon", name: "Estrella" },
];

/** Marca del cliente en la portada: sus iniciales, un icono o una imagen (subida o tomada de un enlace). */
export type ClientMark = { mode: "initials" } | { mode: "icon"; icon: string } | { mode: "image"; image: string };
export function parseClientMark(raw: string | null): ClientMark {
  if (!raw) return { mode: "initials" };
  if (isLogo(raw)) return { mode: "image", image: raw }; // formato anterior: el logo tal cual
  try {
    const d = JSON.parse(raw) as { mode?: string; icon?: unknown; image?: unknown };
    if (d.mode === "icon" && typeof d.icon === "string" && CLIENT_ICONS.some((i) => i.id === d.icon)) return { mode: "icon", icon: d.icon };
    if (d.mode === "image" && isLogo(d.image)) return { mode: "image", image: d.image };
  } catch { /* valor roto: iniciales */ }
  return { mode: "initials" };
}

/** Enlace de imagen aceptable para el logo del cliente: http(s) y con pinta de URL. */
export function isImageLink(v: string): boolean {
  try { const u = new URL(v.trim()); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
}
