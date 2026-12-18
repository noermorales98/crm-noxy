/**
 * Teclado del patrón de pestañas (WAI-ARIA): flechas cambian de pestaña con vuelta al final, Inicio y Fin saltan
 * a los extremos. Devuelve la pestaña a la que ir o null si la tecla no es de pestañas (así no se secuestran
 * Tab, Intro ni las letras).
 */
export function nextTabIndex(key: string, current: number, total: number): number | null {
  if (total <= 0) return null;
  switch (key) {
    case "ArrowRight":
      return (current + 1) % total;
    case "ArrowLeft":
      return (current - 1 + total) % total;
    case "Home":
      return 0;
    case "End":
      return total - 1;
    default:
      return null;
  }
}
