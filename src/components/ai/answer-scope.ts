import { createContext } from "react";

/** De qué respuesta forma parte una tarjeta. */
export type AnswerScope = {
  /** Se está escribiendo ahora. */
  streaming: boolean;
  /**
   * Recién escrita en esta pantalla y por primera vez. Las tarjetas que corren solas (borrador, tarea) solo lo hacen aquí:
   * al reabrir un chat o al reintentar esperan un clic, para no crear dos veces lo mismo.
   */
  fresh: boolean;
  /** Chat al que pertenece. La dirección de un chat nuevo todavía no lo dice. */
  chatId?: string;
};

// Va por contexto, y no por propiedades, para que los componentes del Markdown sean siempre los mismos objetos: si
// cambiaran con cada trozo que llega, React desmontaría las tarjetas y los gráficos ya dibujados.
export const AnswerScopeContext = createContext<AnswerScope>({ streaming: false, fresh: false });
