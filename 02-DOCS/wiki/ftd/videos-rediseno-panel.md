---
author: Noeli
branch: feat/videos-rediseno
status: in-progress
---

# Rediseño de /contenido/videos: panel de estadísticas y hoja de cálculo

## Intent
Que /contenido/videos se lea de un vistazo: minimalista, fácil de usar para personas no técnicas, con estadísticas de nombres claros, gráficos de varios tipos y una tabla compacta con aspecto de hoja de cálculo (tipo Excel).

## Scope
- Lógica pura nueva `src/lib/video-dashboard.ts` (periodos, totales, comparativa, series, grupos, mejor/peor 20 %, conclusiones en lenguaje llano, orden).
- Gráficos SVG propios `src/components/videos/` (sin librería nueva): área, dona, barras horizontales, columnas, barra apilada 100 %, minigráficos.
- Página reorganizada en pestañas: Resumen · Hoja de videos · Redes conectadas.
- Hoja: filas de 32 px, cuadrícula completa, números de fila, cabecera fija, orden por columna, búsqueda, filtro por plataforma, barras de datos y escala de color en «Interacción», fila de totales.
- Se mantienen: importar CSV/PDF, agregar/editar, desde calendario, selección y borrado por lotes, Estadísticas de redes.
- Fuera de alcance: cambios en la API o la base de datos; edición en línea de celdas.

## Checklist
- [x] Pruebas de `video-dashboard` en verde (`npm test`)
- [x] `tsc` sin errores nuevos en los archivos tocados
- [x] `eslint` limpio en los archivos tocados
- [x] `next build` OK
- [ ] Revisado en el navegador (escritorio y móvil): pendiente, sin herramientas de navegador en la sesión

## Evidence
- 2026-12-07 · `npm test`: 1347 pruebas, 1347 en verde, 0 fallos (10 nuevas en `src/lib/video-dashboard.test.ts`).
- 2026-12-07 · `npx tsc --noEmit`: 0 errores en `app/contenido/videos`, `src/components/videos`, `src/lib/video-dashboard`.
- 2026-12-07 · `npx eslint` sobre los archivos tocados: sin avisos.
- 2026-12-07 · `npx next build`: compila; la ruta /contenido/videos se genera.

## Next
Revisión visual por la persona en http://localhost:3100/contenido/videos; ajustar lo que pida; luego commit local en `feat/videos-rediseno`.
