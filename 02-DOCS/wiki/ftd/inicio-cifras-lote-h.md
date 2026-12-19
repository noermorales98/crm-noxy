---
author: Noeli
branch: inicio-cifras-h
status: done
---
# Inicio · franja de cifras, Lote H de la critique (F20, F25, F26)

## Intent
- F20: con 6 cifras en 4 columnas la segunda fila deja 2 celdas vacías y, en escritorio, el divisor bajo una celda no continúa bajo la vecina cuando alturas distintas rompen la línea. Parece sin terminar.
- F25: cada cifra con enlace se lee dos veces con lector de pantalla: `<dt>` «Clientes activos» y luego el enlace «Clientes activos: 4».
- F26: la cifra usa 28 px y el título de «Hoy» 15 px, fuera de la escala de DESIGN.md (Headline 24, Title 16).

## Scope
Dentro:
- `src/lib/stat-layout.ts` (nuevo, puro y probado): columnas en escritorio según el número de cifras (1–4 → n; 5 → 5; 6 → 3; 7+ → 4) y cuántas columnas ocupa cada celda para que la última fila quede llena (también en la rejilla de 2 columnas de móvil).
- `StatStrip.tsx`: rejilla con `gap-px` sobre fondo de línea (divisores continuos aunque las celdas tengan alturas distintas) y anchos según `statLayout`; sin `sr-only` duplicado; `<dt>` con `aria-hidden` cuando la celda es un enlace (el enlace ya se llama «etiqueta: valor»); cifra a 24 px.
- `TodayStrip.tsx`: título de sección a 16 px (`text-base`).
Fuera, con motivo: el tamaño `text-xl` (20 px) de la cifra en pantallas muy pequeñas se sustituye por 24 px (no hay escala de 20); si desborda a 320 px se ve en el navegador. Otros usos de `StatStrip` fuera de Inicio heredan el cambio de rejilla y el de tamaño.

## Checklist
- [x] Test rojo de `statLayout` y del contrato de `StatStrip`/`TodayStrip`.
- [x] `statLayout` y cambios en `StatStrip` y `TodayStrip`.
- [x] `rsc risk`, revisor fresco, tests, tsc, build.
- [x] Navegador: 6 cifras en 3×2 sin celdas vacías, a 375 px sin desbordar, divisores continuos.

## Evidence
- Rojo por aserción (7 fallos), luego verde. Final: `npm test` 1662 pass / 0 fail; `tsc` 0; `npm run build` exit 0.
- `rsc risk`: tier 1. Revisor fresco, ronda 1: 1 blocker, 3 should-fix, 4 nits.
  - L1 blocker, fixed: la última celda arrastraba el `col-span-2` de móvil a escritorio porque `lg:col-span-1` no se emitía (1, 3 y 5 cifras: `ClientDetail` con 5, Bóveda con 3). Ahora la clase `lg:` es siempre explícita y el contrato la fija.
  - L2, L3, fixed: el contrato dejaba pasar `gap-px` en un comentario y no ataba los spans a las clases → se prueba sobre el código sin comentarios y con `BASE_SPAN[baseSpans[index]]`, `LG_SPAN[lgSpans[index]]`, `LG_COLS[lgCols]`.
  - L4 should-fix, aparcado → resuelto por medición: la cifra fija de 24 px a 320 px no desborda (celdas de 140 px, sin desborde de celda ni de página).
  - L5 nit, fixed: sin cifras no se pinta la caja. L8, fixed: más cobertura de `statLayout` (0 y 10–12).
  - L6 nit, intencional: `aria-hidden` en el `<dt>` con enlace (el enlace lleva «etiqueta: valor»). L7, irrelevante: hoy todos los usos pasan texto o número.
  - Mutantes comprobados: quitar `lg:col-span-1` y quitar `gap-px` del className hacen fallar el contrato.
- Navegador (worktree en :3003, sesión real): 1280 px, 6 cifras en 3×2 (3 columnas, 2 filas, celdas de 315 px, sin hueco); los 6 `<dt>` con `aria-hidden` y enlaces «Cobros recibidos (mes): $6,500 MXN», etc., una sola vez; 320 px: 2 columnas, sin desborde, cifra a 24 px. Captura a 1280 px: divisores continuos bajo «Pipeline activo» (la celda más alta).
- No verificado: 1, 3, 5 y 7 cifras pintadas (la BD local tiene 6); eso lo cubre el test de reparto y el contrato, no una captura. Tampoco he probado con lector de pantalla real.
- Anotado: `StatStrip` también lo usan Bóveda, Marcas y `ClientDetail`; heredan el reparto y el tamaño de 24 px.

## Next
Fusionar la rama `inicio-cifras-h` en main. Siguiente: F8, F9, F10, F18 y el pulido final.
