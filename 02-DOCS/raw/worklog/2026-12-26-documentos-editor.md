# Docs: editor visual (entrega 2 de 3)

- Qué: escribir en Docs con formato a la vista, barra, menú `/`, tablas, tareas, imágenes e índice. También en el enlace de edición.
- Por qué: se escribía en Markdown, con símbolos a la vista.
- Dónde: `src/lib/kb-doc-*.ts`, `src/lib/kb-sheet.ts`, `src/lib/kb-image*.ts`, `src/components/kb/KbSheet*.tsx`, `kb-sheet.css`. Plan §8–§14 en `02-DOCS/wiki/sdd/plans/documentos-editor-visual.md`.
- Cambio pedido al verlo: página blanca completa y más ancha, como Notion, y PDF en carta. Decisión en `02-DOCS/wiki/sdd/decisions.md`.
- Resultado y límites: `02-DOCS/wiki/sdd/verifications/documentos-editor-visual-entrega-2-2026-12-26.md`.
- Tras cambiar `prisma/schema.prisma` hay que reiniciar el servidor de desarrollo; si no, subir imágenes da error 500.
- El interruptor de sincronización solo cubre la carpeta principal: un worktree nuevo no lo hereda.
