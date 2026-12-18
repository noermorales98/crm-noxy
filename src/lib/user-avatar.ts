/**
 * Los avatares de personas que cada quien elige en Mi perfil. Planos, como las figuras de los agentes del asistente:
 * fondo de color, cabeza, pelo y una cara mínima en tinta. Aquí solo van los datos; el dibujo está en
 * src/components/ui/UserAvatar.tsx.
 */
export type Peinado = "corto" | "largo" | "chongo" | "rizado" | "calvo" | "coleta" | "flequillo" | "afro";

export type UserAvatarSpec = {
  id: string;
  fondo: string;
  piel: string;
  pelo: string;
  peinado: Peinado;
  ropa: string;
  lentes?: boolean;
  barba?: boolean;
  aretes?: boolean;
};

/** Paleta de Noxy: los índigos de la marca más tres pasteles cálidos para variar los fondos. */
const FONDO = {
  indigo: "#3545D6",
  indigoSuave: "#7F96F9",
  lavanda: "#DDE3FE",
  lima: "#C8FE37",
  durazno: "#FFD9C7",
  mantequilla: "#FFE9A8",
  menta: "#CFF1DD",
  rosa: "#F9D3E6",
};
const PIEL = { clara: "#f6d5b8", media: "#e3b088", morena: "#c48a5c", oscura: "#8d5a3b", profunda: "#5e3b26" };
const PELO = { negro: "#0B0B18", cafe: "#6b3e26", rubio: "#e0b04a", canas: "#bdb7ad", rojo: "#c2553a" };

export const USER_AVATARS: readonly UserAvatarSpec[] = [
  { id: "ana", fondo: FONDO.mantequilla, piel: PIEL.media, pelo: PELO.cafe, peinado: "largo", ropa: FONDO.indigo, aretes: true },
  { id: "beto", fondo: FONDO.lavanda, piel: PIEL.clara, pelo: PELO.negro, peinado: "corto", ropa: FONDO.indigo },
  { id: "caro", fondo: FONDO.rosa, piel: PIEL.morena, pelo: PELO.negro, peinado: "chongo", ropa: FONDO.indigoSuave, lentes: true },
  { id: "dani", fondo: FONDO.menta, piel: PIEL.oscura, pelo: PELO.negro, peinado: "rizado", ropa: FONDO.lima },
  { id: "elena", fondo: FONDO.durazno, piel: PIEL.clara, pelo: PELO.rubio, peinado: "coleta", ropa: FONDO.indigo },
  { id: "fer", fondo: FONDO.lima, piel: PIEL.media, pelo: PELO.cafe, peinado: "flequillo", ropa: FONDO.indigo, lentes: true },
  { id: "gabo", fondo: FONDO.indigo, piel: PIEL.morena, pelo: PELO.negro, peinado: "calvo", ropa: FONDO.lima, barba: true },
  { id: "hilda", fondo: FONDO.menta, piel: PIEL.media, pelo: PELO.canas, peinado: "chongo", ropa: FONDO.indigo, lentes: true },
  { id: "ivan", fondo: FONDO.rosa, piel: PIEL.clara, pelo: PELO.rojo, peinado: "corto", ropa: FONDO.indigoSuave, barba: true },
  { id: "jade", fondo: FONDO.lavanda, piel: PIEL.profunda, pelo: PELO.negro, peinado: "afro", ropa: FONDO.indigo, aretes: true },
  { id: "kike", fondo: FONDO.indigoSuave, piel: PIEL.oscura, pelo: PELO.negro, peinado: "flequillo", ropa: FONDO.mantequilla },
  { id: "luz", fondo: FONDO.durazno, piel: PIEL.morena, pelo: PELO.negro, peinado: "largo", ropa: FONDO.indigo, lentes: true },
];

/** ¿Es el id de un avatar que existe? Lo usa el servidor antes de guardar. */
export const isUserAvatarId = (id: unknown): id is string => typeof id === "string" && USER_AVATARS.some((a) => a.id === id);

export const userAvatarById = (id: string | null | undefined): UserAvatarSpec | null => USER_AVATARS.find((a) => a.id === id) ?? null;

/**
 * Lo que llega del cliente: un id de avatar, `null` para volver a la foto por defecto (iniciales o figura según sexo), o
 * un valor inválido que se rechaza.
 */
export function parseUserAvatar(value: unknown): { ok: true; avatar: string | null } | { ok: false } {
  if (value === null) return { ok: true, avatar: null };
  return isUserAvatarId(value) ? { ok: true, avatar: value } : { ok: false };
}
