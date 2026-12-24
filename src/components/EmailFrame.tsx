"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Cuerpo de un correo en un iframe que rellena todo el alto disponible del panel de lectura y crece
 * con su contenido (sin barra de desplazamiento interna). El padre debe ser una columna flex.
 */
export default function EmailFrame({ html, title, sandbox = "allow-same-origin allow-popups allow-popups-to-escape-sandbox" }: { html: string; title: string; sandbox?: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);
  // El navegador no aplica `:focus-visible` a un iframe: se marca aquí cuando se llega con el teclado, no con un clic.
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const observer = useRef<ResizeObserver | null>(null);

  const measure = useCallback(() => {
    const doc = ref.current?.contentDocument;
    if (doc?.documentElement) setHeight(Math.ceil(doc.documentElement.scrollHeight));
  }, []);

  const onLoad = useCallback(() => {
    measure();
    observer.current?.disconnect();
    // Las teclas pulsadas dentro del correo llegan a la página: sin esto los atajos dejan de ir tras hacer clic en él.
    ref.current?.contentDocument?.addEventListener("keydown", (event) => {
      const { key, code, metaKey, ctrlKey, altKey, shiftKey } = event;
      const allowed = ref.current?.dispatchEvent(new KeyboardEvent("keydown", { key, code, metaKey, ctrlKey, altKey, shiftKey, bubbles: true, cancelable: true }));
      if (allowed === false) event.preventDefault();
    });
    const view = ref.current?.contentWindow;
    let pointer = false;
    view?.addEventListener("pointerdown", () => {
      pointer = true;
      setKeyboardFocus(false);
    }, true);
    view?.addEventListener("focus", () => setKeyboardFocus(!pointer));
    view?.addEventListener("blur", () => {
      pointer = false;
      setKeyboardFocus(false);
    });
    const body = ref.current?.contentDocument?.body;
    if (body && typeof ResizeObserver !== "undefined") {
      observer.current = new ResizeObserver(measure);
      observer.current.observe(body);
    }
  }, [measure]);

  useEffect(() => () => observer.current?.disconnect(), []);

  return (
    <iframe
      ref={ref}
      srcDoc={html}
      sandbox={sandbox}
      onLoad={onLoad}
      title={title}
      className={`w-full flex-1 border-0 ${keyboardFocus ? "outline-2 -outline-offset-2 outline-focus" : ""}`}
      style={{ minHeight: Math.max(height, 320) }}
    />
  );
}
