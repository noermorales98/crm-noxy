# Docs: gráficos, recuadros y diagramas (entrega 3 de 3)

- Qué: poner en un documento gráficos (barras, líneas, dona), recuadros de cinco clases y diagramas de pasos, sin escribir código. Se ven al leer, por enlace y en el PDF.
- Por qué: la entrega 3 de la spec; era lo que faltaba para sustituir a Notion en documentos.
- Dónde: `src/lib/kb-visual.ts` (formato), `kb-visual-scene.ts` (dibujo, común a pantalla y PDF), `kb-callout.ts`, `src/components/kb/KbVisual*.tsx`, `kb-pdf-vector.ts`, `notion-blocks.ts`. Plan §15–§18 en `02-DOCS/wiki/sdd/plans/documentos-editor-visual.md`.
- Resultado y límites: `02-DOCS/wiki/sdd/verifications/documentos-editor-visual-entrega-3-2026-12-26.md`.
- Aprendido: los textos de un documento llegan a visitantes sin sesión. Toda expresión regular o bucle que los lea se prueba con miles de caracteres repetidos.
- Aprendido: si el servidor de desarrollo no recoge un cambio de `app/globals.css`, basta con volver a guardar el fichero con algún cambio.
- Siguiente: que la dueña lo pruebe; después, commit. Antes de publicar, revisión humana de los enlaces públicos y los SQL de las entregas 1 y 2.
