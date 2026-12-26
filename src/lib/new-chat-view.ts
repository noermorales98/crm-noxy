export const NEW_CHAT_PATH = "/assistant/new";
/** Lo lanza «Nuevo chat» de la barra: si ya estás en esa dirección, navegar no cambia nada y hay que vaciar la pantalla. */
export const NEW_CHAT_EVENT = "assistant:new-chat";

type ClickKeys = { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean };
/** Clic normal: sin teclas que abren otra pestaña o descargan el enlace. */
export const isPlainClick = (e: ClickKeys) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

/** Para el `onClick` de los enlaces que abren un chat nuevo. */
export function announceNewChat(event: ClickKeys) {
  if (isPlainClick(event)) window.dispatchEvent(new CustomEvent(NEW_CHAT_EVENT));
}

/**
 * Qué hace la pantalla de chat nuevo cuando cambia la dirección. La primera respuesta la cambia a /assistant/<id> con
 * `replaceState`, sin cambiar de pantalla: para Next sigue siendo «new», y volver a /assistant/new no la reinicia.
 * - `restart`: se volvió a «nuevo» desde el chat que nació aquí; toca vaciarla.
 * - `open`: la dirección es de un chat que esta pantalla no tiene (p. ej. con «Atrás»); toca abrirlo de verdad.
 */
export function newChatStep(previousPath: string, path: string, publishedId: string | null): "stay" | "restart" | "open" {
  if (path === NEW_CHAT_PATH) return previousPath === NEW_CHAT_PATH ? "stay" : "restart";
  if (!path.startsWith("/assistant/")) return "stay";
  return publishedId !== null && path === `/assistant/${publishedId}` ? "stay" : "open";
}
