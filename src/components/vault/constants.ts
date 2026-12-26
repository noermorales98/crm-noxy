import {
  GlobalIcon,
  InstagramIcon,
  Facebook01Icon,
  Linkedin01Icon,
  Link01Icon,
} from "@hugeicons/core-free-icons";

export const SOCIAL_PLATFORMS = [
  { value: "instagram", label: "Instagram", icon: InstagramIcon, color: "text-pink-500" },
  { value: "facebook", label: "Facebook", icon: Facebook01Icon, color: "text-blue-600" },
  { value: "linkedin", label: "LinkedIn", icon: Linkedin01Icon, color: "text-blue-500" },
  { value: "tiktok", label: "TikTok", icon: GlobalIcon, color: "text-text-primary" },
  { value: "youtube", label: "YouTube", icon: GlobalIcon, color: "text-red-600" },
  { value: "twitter", label: "Twitter / X", icon: GlobalIcon, color: "text-text-primary" },
  { value: "whatsapp", label: "WhatsApp", icon: GlobalIcon, color: "text-green-500" },
  { value: "website", label: "Sitio web", icon: GlobalIcon, color: "text-text-secondary" },
  { value: "otro", label: "Otro", icon: Link01Icon, color: "text-text-secondary" },
];

export type VaultEntry = {
  id: string;
  type: string;
  label: string;
  username: string | null;
  password: string | null;
  url: string | null;
  notes: string | null;
  /** Hay algo guardado que el servidor no pudo descifrar. */
  unreadable?: boolean;
  passwordUnreadable?: boolean;
  notesUnreadable?: boolean;
};

export type VaultFields = { label: string; username: string; password: string; url: string; notes: string };

/** Botón de solo icono de una fila: 44 px en táctil y 36 px en escritorio. */
export const rowIconButton =
  "flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary hover:bg-nav-hover hover:text-text-primary lg:size-10";

/** Sigue a «No se …»: dice qué dato guardado no se pudo descifrar. */
export function unreadableText(entry: VaultEntry): string {
  if (entry.passwordUnreadable && entry.notesUnreadable) return "pueden leer la contraseña ni las notas guardadas";
  return entry.notesUnreadable ? "pueden leer las notas guardadas" : "puede leer la contraseña guardada";
}
