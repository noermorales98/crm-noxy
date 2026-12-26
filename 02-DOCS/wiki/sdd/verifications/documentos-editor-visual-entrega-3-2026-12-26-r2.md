---
type: verification
title: Verificación — documentos-editor-visual, entrega 3 (r2) — 2026-12-26
description: Correcciones tras revisar la entrega 3 y los enlaces públicos de documentos.
tags: [sdd, verification]
timestamp: 2026-12-26T23:06:24Z
topic: sdd
slug: documentos-editor-visual
source_state: 2fc9d332 (dirty, rama docs-revision, sin commit)
---

# Verificación — documentos-editor-visual, entrega 3 (r2) — 2026-12-26

## Control
- `npm test`: 2564 en verde, 0 fallos, 24 saltadas (base de datos). `tsc`: 0 errores. `eslint` de lo tocado: 0 errores. `next build`: compila.

## Corregido
- [x] Una propuesta podía caer en otra frase igual si había gráficos o recuadros: `kb-suggestions.test.ts` y la página real pintada en JSDOM.
- [x] Con un enlace de comentar se podían cambiar o borrar notas ajenas (**ya en producción**). Ahora hace falta una llave que solo recibe quien la escribe: `kb-link-notes.test.ts` y rutas reales contra la base local.
- [x] Topes desde enlaces: 200 notas pendientes y 20 por minuto por página, 1 MB por documento. 25 notas a la vez contra la base local: 20 guardadas.
- [x] Un proyecto público ya no enseña títulos de subpáginas de un documento.
- [x] «0,500» es 0.5. Los diagramas horizontales se dibujan en horizontal si caben. El PDF no corta textos de flechas. Textos enormes y recuadros muy anidados no dan error. Un recuadro vacío no se pierde.

## Revisión
Un revisor miró la entrega y los enlaces públicos; otro, estas correcciones. El segundo halló tres fallos:
- Borrar el primer párrafo de un recuadro quitaba el recuadro: corregido, con prueba.
- Los motivos de los topes no se enseñaban: corregido; no visto en el navegador.
- El tope por minuto se puede evitar borrando las notas propias: aceptado, ver límites.

Los arreglos de esa segunda revisión no los ha mirado otro revisor.

## Capas no ejecutadas
- **SUSTITUIDA** — navegador: el servidor del 3000 estaba apagado. Se ejecutaron las rutas y la lectura de la página fuera de él; no detecta fallos de aspecto ni de `localStorage`.

## Límites aceptados
- Crear y borrar notas propias sin parar no choca con el tope por minuto. No deja filas guardadas, y el aviso al equipo no se repite mientras haya uno sin leer (`notifications.ts`).
- No hay límite de frecuencia para leer ni para guardar el documento por enlace.
- Quien dejó notas antes de este cambio, o cambia de navegador, ya no puede editarlas; el equipo sí las resuelve.
- El enlace de un proyecto sigue entregando correo y teléfono de los registrados: decisión pendiente de la dueña.

## Cómo volver atrás
- Revertir el commit. No hay cambios de base de datos.

## Veredicto: pendiente
Falta verlo en el navegador y la revisión humana de los enlaces públicos.
