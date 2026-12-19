export type ViewportBox = { top: number; height: number };
export type VisualViewportLike = { height: number; offsetTop: number; scale?: number };

/** Lo que mide el teclado como mínimo; la barra del navegador que se esconde queda por debajo. */
export const KEYBOARD_MIN_PX = 120;

/**
 * En iOS y en Android el teclado no reduce la página (`window.innerHeight`): solo encoge el viewport visual.
 * Devuelve ese viewport visual cuando el teclado está abierto, para que un modal anclado abajo se ponga
 * encima del teclado. Sin teclado, con zoom del usuario o sin `visualViewport`, devuelve `null` y el
 * modal conserva su CSS (también cuando el navegador sí encoge la página, como Android con resizes-content).
 */
export function keyboardBox(layoutHeight: number, visual: VisualViewportLike | null): ViewportBox | null {
  if (!visual) return null;
  if ((visual.scale ?? 1) > 1.01) return null;
  if (layoutHeight - visual.height < KEYBOARD_MIN_PX) return null;
  return { top: Math.max(0, visual.offsetTop), height: visual.height };
}

export type KeyboardWindow = { innerHeight: number; visualViewport: (VisualViewportLike & EventTarget) | null };

/** Avisa de la caja del teclado ahora y cada vez que cambia el viewport visual; devuelve la función que deja de escuchar. */
export function watchKeyboardBox(win: KeyboardWindow, onChange: (box: ViewportBox | null) => void): () => void {
  const visual = win.visualViewport;
  if (!visual) return () => {};
  const update = () => onChange(keyboardBox(win.innerHeight, visual));
  update();
  visual.addEventListener("resize", update);
  visual.addEventListener("scroll", update);
  return () => {
    visual.removeEventListener("resize", update);
    visual.removeEventListener("scroll", update);
  };
}
