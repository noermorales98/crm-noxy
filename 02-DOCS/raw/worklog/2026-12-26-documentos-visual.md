# Docs: gráficos, recuadros y diagramas (entrega 3 de 3)

- Qué: poner en un documento gráficos (barras, líneas, dona), recuadros de cinco clases y diagramas de pasos, sin escribir código. Se ven al leer, por enlace y en el PDF.
- Por qué: la entrega 3 de la spec; era lo que faltaba para sustituir a Notion en documentos.
- Dónde: `src/lib/kb-visual.ts` (formato), `kb-visual-scene.ts` (dibujo, común a pantalla y PDF), `kb-callout.ts`, `src/components/kb/KbVisual*.tsx`, `kb-pdf-vector.ts`, `notion-blocks.ts`. Plan §15–§18 en `02-DOCS/wiki/sdd/plans/documentos-editor-visual.md`.
- Resultado y límites: `02-DOCS/wiki/sdd/verifications/documentos-editor-visual-entrega-3-2026-12-26.md`.
- Aprendido: los textos de un documento llegan a visitantes sin sesión. Toda expresión regular o bucle que los lea se prueba con miles de caracteres repetidos.
- Aprendido: si el servidor de desarrollo no recoge un cambio de `app/globals.css`, basta con volver a guardar el fichero con algún cambio.
- Siguiente: que la dueña lo pruebe; después, commit. Antes de publicar, revisión humana de los enlaces públicos y los SQL de las entregas 1 y 2.

## Segunda ronda: revisión de la entrega 3 y de los enlaces públicos
- Qué: se corrigen las propuestas que caían en otra frase, las notas ajenas que cualquiera podía cambiar, los topes desde enlaces y varios detalles.
- Dónde: `kb-markdown-index.ts`, `kb-suggestion-anchors.ts`, `kb-note-key.ts`, `app/api/public/kb/share/**`, `kb-visual-scene.ts`.
- Aprendido: lo que se pinta y no está en el texto (o al revés) descoloca las propuestas. Va en `hidden` del índice.
- Aprendido: un nombre no prueba quién eres; lo ve cualquiera que abra las notas.
- Siguiente: verlo en el navegador y guardarlo. Acta: `documentos-editor-visual-entrega-3-2026-12-26-r2.md`.
