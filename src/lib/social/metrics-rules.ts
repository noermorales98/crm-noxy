// Reglas puras de medición (entrega 1 de Contenido conectado). Sin red ni base de datos.

const DAY_MS = 86_400_000;
/** Cada publicación se mide a las 24 h y a los 3, 7 y 30 días de publicada; después ya no. */
export const MILESTONE_DAYS = [1, 3, 7, 30];

/** ¿Toca medir? Nunca medida → sí. Si no, solo si pasó un hito posterior a su última medición. */
export function isDue(publishedAt: Date, measuredAt: Date | null, now: Date): boolean {
  if (measuredAt === null) return true;
  return MILESTONE_DAYS.some((d) => {
    const at = publishedAt.getTime() + d * DAY_MS;
    return at <= now.getTime() && measuredAt.getTime() < at;
  });
}

export type PostNumbers = { views: number | null; reach: number | null; likes: number | null; comments: number | null; saves: number | null; shares: number | null; interactions: number | null };

/** Interacciones sobre alcance (en %). `null` si falta el alcance o es 0: no se inventa un cero. */
export function engagement(m: PostNumbers): number | null {
  if (m.reach === null || m.reach <= 0) return null;
  const parts = [m.likes, m.comments, m.saves, m.shares];
  const total = m.interactions ?? (parts.some((p) => p !== null) ? parts.reduce<number>((a, p) => a + (p ?? 0), 0) : null);
  if (total === null) return null;
  return Math.round((total / m.reach) * 10_000) / 100;
}

export const INSIGHTS_SCOPE: Record<string, string> = { INSTAGRAM: "instagram_manage_insights", FACEBOOK: "read_insights" };

/** ¿La cuenta tiene concedido el permiso de estadísticas? `scopes` es la lista separada por comas que se guardó al conectar. */
export function hasInsightsScope(network: string, scopes: string | null): boolean {
  const need = INSIGHTS_SCOPE[network];
  return !!need && (scopes ?? "").split(",").includes(need);
}

export type MetricsStatus = "OK" | "NO_PERMISSION" | "RECONNECT" | "ERROR";
export const STATUS_TEXT: Record<MetricsStatus, string> = {
  OK: "Medición al día",
  NO_PERMISSION: "Falta el permiso de estadísticas: vuelve a conectar la cuenta",
  RECONNECT: "El acceso venció: vuelve a conectar la cuenta",
  ERROR: "Meta no entregó las estadísticas; se reintentará solo",
};
