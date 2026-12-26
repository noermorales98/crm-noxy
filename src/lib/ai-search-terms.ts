// Palabras clave de un mensaje para buscar en el CRM. Función pura (sin base de datos).

const STOP = new Set(["para", "como", "pero", "esto", "esta", "este", "esos", "esas", "quiero", "puedes", "dame", "hazme", "sobre", "tiene", "tengo", "cual", "cuales", "donde", "cuando", "porque", "todo", "todos", "toda", "todas", "algo", "mas", "hay", "los", "las", "una", "uno", "que", "con", "del", "por", "mis", "muestra", "dime", "necesito", "haz", "hola", "gracias", "buenas", "favor"]);

/** Palabras con peso del mensaje (sin acentos, ≥4 letras, sin muletillas), para buscar en docs, contenido y videos. */
export function searchTerms(message: string): string[] {
  const words = message
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length >= 4 && !STOP.has(w));
  return [...new Set(words)].slice(0, 5);
}


/** Palabras del propio CRM: nombran una pantalla, no a alguien. Buscarlas en nombres y títulos solo traería ruido. */
const CRM_WORDS = /^(deals?|leads?|tareas?|contactos?|empresas?|clientes?|citas?|ventas?|proyectos?|cotizacion(es)?|correos?|email|contenido|videos?|pipeline|semanas?|mes(es)?|hoy|ayer|manana|resumen|resume|crea(r)?|redacta(r)?|seguimiento|grafico|grafica|muestrame|cuant[oa]s?|vencid[oa]s?|pendientes?|abiert[oa]s?|nuev[oa]s?|estado|avance|cobros?|pagos?|mensaje|informe|propuesta|quien|usa|ver|dar|son|sus|sin|fue|era|van|vez|voy|soy|muy|otr[oa]s?|cada|desde|hasta|entre|ahora|ultim[oa]s?|tipo|lista|reel|semanal)$/;

/**
 * Palabras para buscar personas, empresas y registros por nombre. Admite nombres de 3 letras («Ana», «Leo») si van con
 * mayúscula, que `searchTerms` descarta por cortas.
 */
export function recordTerms(message: string): string[] {
  const words = message.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const out = words.flatMap((w) => {
    const plain = w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const isShortName = plain.length === 3 && /^\p{Lu}/u.test(w);
    return (plain.length >= 4 || isShortName) && !STOP.has(plain) && !CRM_WORDS.test(plain) ? [plain] : [];
  });
  return [...new Set(out)].slice(0, 5);
}
