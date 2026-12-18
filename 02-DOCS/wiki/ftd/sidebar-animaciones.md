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

## Contenido de la derecha y parpadeo (2026-12-18, segunda petición)
- **Causa del parpadeo:** Inicio (`/`) montaba su propio marco (`HomeDashboardShell`) y el resto usaba el de `AppShell`. Entrar o salir de Inicio desmontaba el marco entero (sidebar, buscador, correo…) y lo montaba otra vez con `crm-shell-enter` (toda la pantalla desde opacidad 0).
- **Arreglo:** `AppShell` envuelve también Inicio cuando hay sesión y empresa; `HomeDashboardShell` se borra; la landing sin sesión sigue igual.
- **Transición del contenido:** `useContentTransition` (en `DashboardShell`) hace entrar cada bloque nuevo de la hoja con opacidad y 4px (220ms). La pantalla de carga espera 160ms: si la pantalla llega antes, no destella.
- [x] Inicio → Tareas → Inicio por el sidebar: mismo marco y misma sidebar (no se desmontan), opacidad del marco siempre 1, la hoja nunca queda vacía, el contenido entra en 220ms.
- [x] Mientras Pipeline compila, Inicio sigue visible entero; llega Pipeline completo. Sin errores en consola ni servidor.
- [x] `npm test` 1467 pass, `tsc` 0, ESLint limpio.
- [ ] Landing sin sesión: no probada en vivo (habría que cerrar sesión); la lógica no cambia para ese caso.

## Ficha descolocada (2026-12-18, tercera petición)
- **Síntoma:** al elegir un modo, la ficha blanca «se salía»: el nombre del modo viajaba fuera de ella y a veces la ficha quedaba en un sitio intermedio.
- **Causas:** (1) se medía con `getBoundingClientRect`, que incluye las animaciones en curso; el ResizeObserver medía a mitad del movimiento y dejaba la ficha en 129px en vez de 114px. (2) El FLIP movía la pestaña entera (icono y nombre) desde su sitio de icono, fuera de la ficha.
- **Arreglo:** la ficha se mide con `offsetLeft/Width` (maquetación, sin transformaciones); solo se mueven los iconos (SVG), no la pestaña; si un cambio interrumpe a otro, la ficha sigue desde donde está; el nombre aparece a los 160ms, cuando la ficha ya llegó.
- [x] Ventas, Contenido y Trabajo: 0 fotogramas con el nombre fuera de la ficha; la ficha termina exactamente sobre su pestaña; el nombre se ve a partir de ~176ms con la ficha ya en su sitio.

## Next
- En desarrollo la primera visita a cada pantalla compila y tarda; en producción el cambio es mucho más rápido.
- Opcional: pasar el resaltado también entre secciones de Recientes o al cambiar de modo (hoy solo dentro de la misma lista).
