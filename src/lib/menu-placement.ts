/** Ancho (px) desde el que hay barra lateral y los menús de la cabecera vuelven a anclarse a su botón. */
export const SIDEBAR_MIN_WIDTH = 1024;

/**
 * Sin barra lateral (móvil y tableta) los botones de la cabecera quedan a la izquierda y un menú anclado a su borde
 * derecho se sale de la pantalla. Ahí el menú se centra en la pantalla: devuelve su `top` (8 px bajo el botón).
 * Con barra lateral devuelve `null`: el menú sigue anclado al botón.
 */
export function centeredMenuTop(buttonBottom: number, viewportWidth: number): number | null {
  return viewportWidth < SIDEBAR_MIN_WIDTH ? buttonBottom + 8 : null;
}
