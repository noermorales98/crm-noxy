// Datos de ejemplo para enseñar el panel de videos sin tocar la base de datos. Deterministas (misma semilla = mismos videos)
// y con patrones reales que descubrir: un gancho, un formato, una duración y unas horas rinden mejor que el resto.
import type { DashVideo } from "./video-dashboard";

const DAY = 86_400_000;
const HOOKS = [
  { name: "Pregunta directa", boost: 1.45 },
  { name: "Dato sorprendente", boost: 1.25 },
  { name: "Historia personal", boost: 1.1 },
  { name: "Error común", boost: 0.95 },
  { name: "Antes y después", boost: 0.8 },
];
const FORMATS = [
  { name: "Tutorial", boost: 1.35 },
  { name: "Talking head", boost: 1.0 },
  { name: "Detrás de cámaras", boost: 1.15 },
  { name: "Tendencia", boost: 0.85 },
  { name: "Testimonio", boost: 0.95 },
];
const PLATFORMS = [
  { name: "Instagram", weight: 0.4, reach: 2400 },
  { name: "TikTok", weight: 0.3, reach: 3600 },
  { name: "Facebook", weight: 0.2, reach: 1300 },
  { name: "YouTube", weight: 0.1, reach: 1800 },
];
const TOPICS = [
  "3 errores al grabar reels", "Cómo escribir un gancho en 5 segundos", "Lo que nadie te dice de vender en Instagram",
  "Un día en la agencia", "Antes y después de una marca", "Así planeamos un mes de contenido", "El truco de la luz natural",
  "Por qué tu reel no se ve", "Cliente real: de 0 a 1.000 seguidores", "La regla de los 3 segundos", "Edición rápida con el móvil",
  "Qué publicar cuando no sabes qué publicar", "Cómo responder comentarios", "Ideas de contenido para restaurantes",
  "Tendencia de la semana", "La pregunta que más nos hacen", "Mitos del algoritmo", "Guion de 30 segundos",
];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` videos repartidos en los últimos `spanDays` días hasta `now`. */
export function demoVideos(now: number, count = 56, spanDays = 120, seed = 7): DashVideo[] {
  const r = rng(seed);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(r() * list.length)];
  const out: DashVideo[] = [];
  for (let i = 0; i < count; i++) {
    let roll = r();
    const platform = PLATFORMS.find(p => (roll -= p.weight) < 0) ?? PLATFORMS[0];
    const hook = pick(HOOKS);
    const format = pick(FORMATS);
    const duration = Math.round(8 + r() * r() * 110);
    const durationBoost = duration < 15 ? 0.9 : duration <= 30 ? 1.3 : duration <= 60 ? 1.05 : 0.7;
    // Hora de Cancún: más tarde y noche rinden más.
    const hourLocal = pick([8, 9, 12, 13, 14, 18, 19, 20, 21, 22]);
    const hourBoost = hourLocal >= 18 ? 1.25 : hourLocal >= 12 ? 1.0 : 0.85;
    const dayAgo = Math.floor(Math.pow(r(), 0.8) * spanDays);
    const midnightLocal = Math.floor((now - 5 * 3_600_000) / DAY) * DAY + 5 * 3_600_000;
    const publishedAt = midnightLocal - dayAgo * DAY + hourLocal * 3_600_000 + Math.floor(r() * 50) * 60_000;
    if (publishedAt > now) continue;
    const quality = hook.boost * format.boost * durationBoost * hourBoost * (0.6 + r() * 0.8);
    const reach = Math.round(platform.reach * (0.5 + r()) * Math.sqrt(quality));
    const views = Math.round(reach * (1.2 + r() * 1.4));
    const rate = 0.012 * quality;
    const shares = Math.round(reach * rate * (0.4 + r() * 0.3));
    const saves = Math.round(reach * rate * (0.5 + r() * 0.4));
    const comments = Math.round(reach * rate * (0.15 + r() * 0.2));
    const likes = Math.round(views * (0.04 + r() * 0.05) * Math.sqrt(quality));
    out.push({
      id: `demo-${i}`,
      title: `${pick(TOPICS)}${r() > 0.7 ? " (parte 2)" : ""}`,
      platform: platform.name,
      publishedAt: new Date(publishedAt).toISOString(),
      reach, views, shares, saves, comments, likes,
      engagementPct: reach > 0 ? (100 * (shares + saves)) / reach : null,
      hookType: hook.name,
      format: format.name,
      durationSeconds: duration,
    });
  }
  return out.sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!));
}
