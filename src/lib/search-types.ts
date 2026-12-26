// Lo que comparten el servidor y el buscador. Aparte, para que el navegador no cargue las consultas.
export type HitType = "contact" | "company" | "deal" | "project" | "task" | "appointment" | "quote" | "form" | "email" | "kb" | "contentClient" | "subscription" | "chat";

export type SearchHit = {
  id: string;
  type: HitType;
  title: string;
  subtitle?: string;
  href: string;
  /** Solo en contactos: para «Escribirle». */
  email?: string;
  phone?: string;
};

export type SearchResponse = { hits: SearchHit[]; failed: HitType[] };

/** Con menos letras no se busca en la base; las acciones y las pantallas sí salen. */
export const SEARCH_MIN = 2;
export const SEARCH_MAX = 80;
