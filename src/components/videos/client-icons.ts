// Iconos disponibles para la marca del cliente. Importados uno a uno (no todo el paquete) para no inflar la página.
import {
  Baby01Icon, Book01Icon, Briefcase01Icon, Building03Icon, Camera01Icon, Car01Icon, Coffee02Icon, Diamond01Icon, Dumbbell01Icon,
  FavouriteIcon, Home01Icon, Hospital01Icon, Leaf01Icon, Mic01Icon, Mortarboard01Icon, MusicNote01Icon, PaintBoardIcon, Pizza01Icon,
  Plant01Icon, Restaurant01Icon, Rocket01Icon, Scissor01Icon, ShoppingBag01Icon, StarIcon, Store01Icon,
} from "@hugeicons/core-free-icons";

type IconData = readonly (readonly [string, Record<string, string | number>])[];
export const ICON_DATA: Record<string, IconData> = {
  Baby01Icon, Book01Icon, Briefcase01Icon, Building03Icon, Camera01Icon, Car01Icon, Coffee02Icon, Diamond01Icon, Dumbbell01Icon,
  FavouriteIcon, Home01Icon, Hospital01Icon, Leaf01Icon, Mic01Icon, Mortarboard01Icon, MusicNote01Icon, PaintBoardIcon, Pizza01Icon,
  Plant01Icon, Restaurant01Icon, Rocket01Icon, Scissor01Icon, ShoppingBag01Icon, StarIcon, Store01Icon,
} as unknown as Record<string, IconData>;

const esc = (v: string | number) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** SVG (24 × 24, trazo) de un icono, en el color pedido. */
export function iconSvg(id: string, color: string): string | null {
  const data = ICON_DATA[id];
  if (!data) return null;
  const body = data.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== "key").map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}="${esc(v)}"`).join(" ")}/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${esc(color)}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" color="${esc(color)}">${body.replaceAll("currentColor", esc(color))}</svg>`;
}
