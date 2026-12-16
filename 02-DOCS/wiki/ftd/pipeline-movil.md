---
author: Noeli
branch: main
status: done
---

# Pipeline de ventas en móvil

## Intent
Que el tablero del pipeline se pueda usar en el móvil igual que en el ordenador (PRODUCT.md: «Ordenador y móvil igual»). Hecho con `/impeccable adapt`.

## Scope
- `app/pipeline/page.tsx`: fila de etapas, fila de categorías, resumen.
- `src/components/ui/Board.tsx`: `BoardColumn` acepta `id` (ancla).
- `src/components/pipeline/PipelineShared.tsx`: `StatCard` no corta la cifra en móvil.
- `src/components/ui/PageHeader.tsx`: en móvil título y subtítulo ocupan hasta dos líneas en vez de cortarse (afecta a todas las pantallas con `PageHeader`).
- Fuera: arrastrar deals entre columnas con el dedo (sigue igual; mover de etapa también se puede desde la ficha del deal).

## Checklist
- [x] Fila «Ir a una etapa» (móvil y tableta, oculta desde 1024px): cada etapa con su número de deals; tocarla desliza el tablero hasta esa columna; la etapa a la vista queda marcada al deslizar a mano; fija arriba al bajar.
- [x] Resumen: cifras completas en móvil (antes «$1,5..», «$81,..»), sin barra de scroll gris.
- [x] Título «Pipeline de ventas» y subtítulo completos en móvil (antes «Pipeline de ..»).
- [x] «Nueva categoría» pasa a botón «+» de 44px en la misma fila de categorías (nombre accesible y tooltip).
- [x] Controles nuevos de 44px; respeta «reducir movimiento».

## Evidence
- 375×812: sin desbordar la página; 12 etapas en la fila, todas de 44px; tocar «Revisión» deja la columna a 16px del borde (margen de página) y bajo la fila fija, aunque la persona hubiera bajado; deslizar a «Entrevista» a mano la marca.
- 768×1024: la fila se ve; «Cotizado» queda a 24px (margen de página).
- 1280×800: la fila no se ve; el resto igual que antes.
- Consola sin errores. `npm test`: 1428 pasan. `tsc` sin errores en los archivos tocados; ESLint solo marca `any` y un `selectInline` sin usar que ya existían.

- Regresión corregida: con dos líneas, un título de una sola palabra que no cabía («Contactos», «Empresas») se recortaba sin puntos suspensivos. Ahora el bloque del título nunca baja del ancho de su palabra más larga (`max-sm:min-w-min`); si no cabe, los botones bajan de fila. Comprobado a 375px en /contacts, /companies, /pipeline y /tasks.

## Límites
- En escritorio la tarjeta «Pipeline en MXN» del resumen sigue cortando la cifra («$81,0..») a 1280px: ya pasaba antes, no se tocó.
- Probado con viewport emulado en Chromium, no en un teléfono real ni con gestos táctiles reales.

## Next
Nada pendiente de esta funcionalidad.
