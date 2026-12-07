// Única fuente de verdad de las redes del Social Hub (fase 0 multi-red). Puro: sin React ni Prisma.
// Declarar una red aquí NO la enciende: solo las de ENABLED_NETWORKS se atienden. Cualquier otro valor falla cerrado.
export const DECLARED_NETWORKS = ["FACEBOOK", "INSTAGRAM", "TIKTOK", "YOUTUBE"] as const;
export type Network = (typeof DECLARED_NETWORKS)[number];

/** Redes que hoy se publican, miden y reconectan. TIKTOK y YOUTUBE se encienden en su propia fase. */
export const ENABLED_NETWORKS = ["FACEBOOK", "INSTAGRAM"] as const;
export type EnabledNetwork = (typeof ENABLED_NETWORKS)[number];

/** Coincidencia exacta, sin normalizar: vacío, minúsculas, espacios u otro valor no son una red atendida. */
export function isEnabled(n: unknown): n is EnabledNetwork {
  return typeof n === "string" && (ENABLED_NETWORKS as readonly string[]).includes(n);
}

export function networkLabel(n: string): string {
  if (n === "FACEBOOK") return "Facebook";
  if (n === "INSTAGRAM") return "Instagram";
  return "Red no disponible";
}

export function networkVisual(n: string): { tone: "facebook" | "instagram" | "neutral" } {
  if (n === "FACEBOOK") return { tone: "facebook" };
  if (n === "INSTAGRAM") return { tone: "instagram" };
  return { tone: "neutral" };
}

/** Enlace para reconectar la cuenta; `null` si la red no tiene flujo de reconexión. */
export function reconnectHref(n: string, clientId: string): string | null {
  return isEnabled(n) ? `/api/social/connect/meta?clientId=${encodeURIComponent(clientId)}` : null;
}

/** Enlace al perfil de la cuenta; `null` si la red no lo tiene. */
export function profileHref(n: string, name: string): string | null {
  if (n === "INSTAGRAM") return `https://www.instagram.com/${name.replace(/^@/, "")}/`;
  if (n === "FACEBOOK") return "https://www.facebook.com/";
  return null;
}
