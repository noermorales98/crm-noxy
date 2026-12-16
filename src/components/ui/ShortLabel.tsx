/**
 * Etiqueta de botón que se acorta en el móvil: «Agregar empresa» se ve «Agregar» por debajo de 640px.
 * El sustantivo solo se oculta a la vista; el lector de pantalla sigue leyendo la acción completa.
 */
export function ShortLabel({ verb, noun }: { verb: string; noun: string }) {
  return (
    <span>
      {verb}
      <span className="max-sm:sr-only"> {noun}</span>
    </span>
  );
}
