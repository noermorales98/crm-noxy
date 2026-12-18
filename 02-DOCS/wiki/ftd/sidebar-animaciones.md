---
author: Noeli
branch: main
status: done
---

# Sidebar: animaciones al cambiar de área

## Intent
La dueña: al hacer clic en el selector de modos y en las filas del sidebar, una animación para cambiar entre áreas.

## Scope (src/components/sidebar/useSidebarMotion.ts)
- **Selector:** la ficha blanca es una capa recortada con `clip-path` que se desliza al modo elegido (300ms). Los iconos se recolocan con FLIP en vez de saltar. El nombre del modo aparece con `crm-label-in`.
- **Lista:** entra desde el lado del modo elegido (derecha si avanzas, izquierda si retrocedes), escalonada 18ms, máx. 6 filas; «Recientes» entra como un bloque.
- **Filas:** al elegir otro destino de la misma lista, el resaltado (el `::before` de la fila) viaja de la fila anterior a la nueva (220ms), bajo el texto.
- Solo `transform`, `opacity` y `clip-path` (regla de DESIGN.md). Con «reducir movimiento» no se crea ninguna animación.

## Checklist
- [x] `npm test` 1466 pass (test nuevo `sidebar-motion.test.ts`), `tsc` 0, ESLint limpio en los archivos tocados.
- [x] Ficha: de Contenido (x=152) a Ventas (x=38) pasando por puntos intermedios (x≈91 a 60ms, ≈41 a 150ms).
- [x] Fila: Contactos → Tareas, el resaltado recorre 72px en ~226ms con su color y se retira; no queda nada marcado.
- [x] Fotograma a 8% de velocidad: la lista de Ventas entra semitransparente; la ficha termina en «Ventas».
- [x] Reducir movimiento simulado: 0 animaciones, la ficha salta directa.
- [x] Riel (⌘B): la ficha encaja en la pestaña vertical (36×36) sin animar el cambio de ancho.
- [x] Panel estrecho (sidebar oculto): no mide 0 ni tapa la franja; la pestaña pinta su ficha.

## Evidence
- El resaltado de fila vive en `::before`; por eso se copia ese pseudo-elemento y se toma su color de la fila anterior (la nueva aún está en su transición de 150ms).
- En una pestaña en segundo plano el navegador pausa las animaciones; un temporizador limpia el resaltado igual.

## Next
- Opcional: pasar el resaltado también entre secciones de Recientes o al cambiar de modo (hoy solo dentro de la misma lista).
