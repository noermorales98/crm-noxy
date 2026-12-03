// Qué significa un error del Social Hub y cómo se arregla. Pura: la usa la pantalla y la prueba.
export type HelpInput = { status: number; code?: string; missing?: string[]; message?: string };
export type Help = { title: string; cause: string; steps: string[] };

const ENV_WHERE = "En Vercel: Settings › Environment Variables; en local: el archivo .env.local. Después vuelve a desplegar o reinicia el servidor.";

const META = ["META_APP_ID", "META_APP_SECRET"];
const R2 = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"];

function configHelp(missing: string[]): Help {
  const list = missing.join(", ");
  const steps = [`Agrega estas variables de entorno: ${list}.`, ENV_WHERE];
  if (missing.some((m) => META.includes(m))) steps.splice(1, 0, "META_APP_ID y META_APP_SECRET salen de tu app en developers.facebook.com (Configuración › Básica).");
  if (missing.some((m) => R2.includes(m) || m === "R2_PUBLIC_BASE_URL")) steps.splice(1, 0, "Las variables R2_* salen de Cloudflare: R2 › tu bucket y Administrar tokens de API.");
  if (missing.includes("TOKEN_ENC_KEY")) steps.splice(1, 0, "TOKEN_ENC_KEY es una clave aleatoria de 32 bytes en base64 (distinta de AUTH_SECRET).");
  return { title: "Falta configurar el servidor", cause: `El servidor no tiene estas variables: ${list}.`, steps };
}

/** Texto fijo y seguro: nunca incluye el mensaje crudo del servidor. */
export function helpFor(i: HelpInput): Help {
  if (i.code === "config") return configHelp(i.missing && i.missing.length ? i.missing : ["(ver la guía de configuración)"]);
  if (i.code === "DB_UNAVAILABLE") return { title: "La base de datos no responde", cause: "El servidor no pudo conectarse a la base de datos.", steps: ["Espera un minuto e inténtalo de nuevo.", "Si sigue igual, revisa el estado del proveedor de la base de datos."] };
  if (i.code === "quota") return { title: "No hay espacio para esta imagen", cause: "El espacio de archivos está lleno o casi lleno.", steps: ["Termina o cancela publicaciones pendientes: sus archivos se liberan al terminar.", "Usa una imagen más liviana."] };
  if (i.code === "busy") return { title: "La publicación está ocupada", cause: "Otra acción la está procesando en este momento.", steps: ["Espera unos segundos y vuelve a intentarlo.", "No pulses el botón dos veces."] };
  switch (i.status) {
    case 0: return { title: "No hay conexión con el servidor", cause: "La petición no llegó.", steps: ["Revisa tu conexión a internet.", "Recarga la página e inténtalo de nuevo."] };
    case 401: return { title: "Tu sesión terminó", cause: "El servidor no reconoce tu sesión.", steps: ["Vuelve a iniciar sesión y regresa a esta pantalla."] };
    case 403: return { title: "No tienes permiso", cause: "Tu usuario no tiene acceso al módulo de contenido o a esta acción.", steps: ["Pide a un propietario o administrador que active el módulo Contenido para ti."] };
    case 404: return { title: "No se encontró", cause: "El cliente, la cuenta o la publicación ya no existe o es de otra organización.", steps: ["Recarga la página.", "Elige de nuevo el cliente en el selector."] };
    case 409: return { title: "La acción choca con el estado actual", cause: "Algo cambió mientras actuabas.", steps: ["Recarga la página y revisa el estado antes de repetirlo."] };
    case 422: return { title: "Algún dato no es válido", cause: "El servidor rechazó los datos enviados.", steps: ["Revisa el texto, la imagen y la fecha elegida.", "La fecha debe ser futura y de hasta 60 días."] };
    case 502: return { title: "Falló un servicio externo", cause: "Meta o el almacenamiento de archivos no respondió bien.", steps: ["Inténtalo de nuevo en unos minutos.", "Si se repite, revisa que la cuenta siga conectada y que el almacenamiento esté configurado."] };
    case 503: return { title: "El servicio no está disponible", cause: "Falta configuración o el servicio está caído.", steps: ["Revisa las variables de entorno de Social Hub (guía de configuración).", "Inténtalo de nuevo en unos minutos."] };
    default: return { title: "Ocurrió un error inesperado", cause: `El servidor respondió con el código ${i.status}.`, steps: ["Recarga la página e inténtalo de nuevo.", "Si se repite, usa «Explicación con IA» o avisa a quien administra el sistema."] };
  }
}
