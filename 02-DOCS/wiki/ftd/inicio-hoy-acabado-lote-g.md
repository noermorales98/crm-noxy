---
author: Noeli
branch: inicio-hoy-g
status: done
---
# Inicio · acabado de la franja «Hoy», Lote G de la critique (F21, F22, F23, F24, F27)

## Intent
La critique (27/40) dejó cinco fallos de acabado en «Hoy»: rojo doble en cada fila atrasada (F21), filas con y sin acción que no alinean (F22), «Hoy» no dice cuántas cosas hay en total (F23), en móvil «Marcar hecho» se come el título (F24) y si falla la carga no hay «Reintentar» (F27).

## Scope
Dentro (todo en `TodayStrip.tsx` y un helper puro en `src/lib/today.ts`):
- F21: el tipo («Tarea vencida», «Contenido»…) va siempre en gris secundario; el rojo solo en el cuándo («atrasada 6 d»).
- F22: columna de acción de ancho fijo desde 640 px: las filas sin acción reservan el mismo hueco, y el cuándo queda siempre en la misma línea.
- F23: la cabecera muestra el total («3 elementos», o «5 de 8» si hay más de los visibles). Se calcula sobre lo visible, así baja al marcar una tarea. «Ver todo» ya existe cuando hay más de 5 (los enlaces «Ver N más en…»); sin más elementos no hay a dónde ir, así que no se inventa un enlace.
- F24: por debajo de 640 px «Marcar hecho» es un botón de solo icono de 44×44 con la misma etiqueta accesible.
- F27: «No se pudo cargar Hoy» y «No se pudieron cargar …» llevan «Reintentar» (`router.refresh()`).
Fuera, con motivo: la franja de cifras (F20, F25, F26) va en el Lote H; F8, F9, F10, F18 son de otras zonas.

## Checklist
- [x] Test rojo del helper de conteo y del contrato de fuentes.
- [x] Helper + cambios en `TodayStrip`.
- [x] `rsc risk`, revisor fresco, tests, tsc, build.
- [x] Navegador 375 px y escritorio: sin rojo doble, cuándo alineado, icono en móvil, total en cabecera.

## Evidence
- Rojo por aserción (6 fallos), luego verde. Final: `npm test` 1652 pass / 0 fail; `tsc` 0; `npm run build` exit 0.
- `rsc risk`: tier 1. Revisor fresco, ronda 1: 0 blockers, 2 should-fix, 3 nits.
  - L1, fixed: los tests de F22/F24 no detectaban quitar `sm:w-32`, `max-sm:px-0` ni el hueco oculto → ahora fijan esas clases.
  - L2, fixed: F23/F27 triviales → `todayMoreTotal` extraído y probado; el test fija `startTransition` y `loading={pending}`.
  - L3 nit, fixed: con una fuente fallida el total sería incompleto → no se muestra.
  - L4 nit, aparcado: tras «Reintentar» en la ruta sin modelo el foco de teclado cae a `body` (ahí no se monta el efecto de recuperación de foco). Es solo la ruta de error; queda para el pulido.
  - L5 nit, irrelevante: el cambio del número de la cabecera no se anuncia (ya se anuncia «Tarea hecha»).
  - Mutantes comprobados: quitar `sm:w-32`, quitar `max-sm:px-0`, sustituir el total oculto por 0 y quitar la transición hacen fallar el contrato.
- Navegador (worktree en :3003): cabecera «3 elementos»; tipo en gris `rgb(85,91,110)` y cuándo en rojo `rgb(180,35,24)`; a 1000 px cada fila reserva 128 px de columna de acción (el cuándo alineado en x=805 en las 3 filas); a 533 px el hueco desaparece.
- No verificado: el botón de icono de 44 px en móvil, «Reintentar» pulsado y el caso «5 de 8»: la BD local solo tiene 3 filas de contenido, sin tareas ni seguimientos. El orden de utilidades de Tailwind (`max-sm:px-0` sobre `px-3`) lo razonó el revisor, no se midió en pantalla.

## Next
Fusionar la rama `inicio-hoy-g` en main. Siguiente: Lote H (franja de cifras F20, F25, F26).
