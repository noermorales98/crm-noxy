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
  if (i.code === "quota") return { title: "No hay espacio para este archivo", cause: "El espacio de archivos está lleno o casi lleno.", steps: ["Termina o cancela publicaciones pendientes: sus archivos se liberan al terminar.", "Usa un archivo más liviano."] };
  // Fase 2: formato de imágenes y video. El motivo exacto lo dice el servidor; aquí solo el qué hacer, con texto fijo.
  if (i.code === "duration") return { title: "El video no cumple la duración", cause: "La red solo acepta videos dentro de un rango de duración (por ejemplo, de 3 segundos a 15 minutos en un Reel de Instagram).", steps: ["Recorta o alarga el video para entrar en el rango que indica el mensaje.", "Vuelve a elegirlo."] };
  if (i.code === "size") return { title: "El archivo pesa demasiado", cause: "La red limita el peso de este tipo de publicación.", steps: ["Comprime el video o la imagen para que pese menos.", "Vuelve a elegirlo."] };
  if (i.code === "format") return { title: "El formato del archivo no sirve aquí", cause: "Esta red acepta otros formatos para este tipo de publicación.", steps: ["Exporta el video en MP4 y las imágenes en JPEG (Facebook también acepta PNG).", "Revisa que el tipo de publicación coincida con el archivo: un Reel lleva video, un carrusel solo imágenes."] };
  if (i.code === "ratio") return { title: "La proporción del video no sirve", cause: "La red acepta una proporción de pantalla limitada.", steps: ["Recorta el video a una proporción entre 9:16 (vertical) y 16:9 (horizontal).", "Vuelve a elegirlo."] };
  if (i.code === "resolution" || i.code === "width") return { title: "La resolución es muy baja", cause: "La red pide un tamaño mínimo en píxeles.", steps: ["Usa un archivo de mayor resolución.", "Vuelve a elegirlo."] };
  if (i.code === "unreadable") return { title: "No se pudo leer el archivo", cause: "El archivo está dañado, vacío o no tiene los datos que la red necesita (por ejemplo, la duración del video).", steps: ["Prueba con otro archivo.", "Si es un video, vuelve a exportarlo como MP4."] };
  if (i.code === "count") return { title: "La cantidad de archivos no coincide", cause: "Un carrusel lleva de 2 a 10 imágenes; un Reel, una historia o un video llevan exactamente un archivo.", steps: ["Ajusta los archivos a la cantidad que pide ese tipo de publicación.", "Si son varias imágenes, elige «Publicación» y súbelas juntas."] };
  if (i.code === "accounts") return { title: "Elige al menos una cuenta", cause: "La publicación necesita saber en qué cuentas se va a publicar para revisar el archivo.", steps: ["Marca una o más cuentas destino y vuelve a intentarlo."] };
  if (i.code === "not_uploaded") return { title: "El archivo aún no se terminó de subir", cause: "El servidor todavía no ve el archivo completo.", steps: ["Espera a que termine la barra de progreso.", "Si no avanza, vuelve a elegir el archivo."] };
  // Casos que la pantalla reconoce por el estado de la cuenta o del envío (no son una respuesta HTTP).
  if (i.code === "reconnect") return { title: "Hay que reconectar una cuenta", cause: "El acceso de la cuenta venció o fue revocado; mientras tanto no se puede publicar en ella.", steps: ["Pulsa «Reconectar» junto a la cuenta en Social Hub y vuelve a autorizar.", "Después reintenta la publicación que quedó pendiente."] };
  if (i.code === "video_rejected") return { title: "La red rechazó el video", cause: "El video llegó a la red, pero no lo aceptó al procesarlo.", steps: ["Exporta el video de nuevo en MP4 (H.264 y audio AAC) y vuelve a subirlo.", "Si se repite, prueba con otro video para saber si el problema es el archivo."] };
  if (i.code === "processing_timeout") return { title: "La red tardó demasiado en procesar el video", cause: "Pasaron 30 minutos y la red no terminó de procesarlo; el archivo se borró para no ocupar espacio.", steps: ["Vuelve a publicar el video: suele ser un retraso de la red.", "Si se repite, usa un video más liviano o más corto."] };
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
