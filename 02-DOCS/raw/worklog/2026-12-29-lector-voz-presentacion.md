# Docs: escuchar y presentar documentos con voz

- Qué: leer documentos y carpetas con la voz del navegador, y presentarlos en grande con todo el texto en gris y en negro lo que suena. Se corrige sobre la frase; doble clic o clic derecho lleva a esa palabra en el documento.
- Por qué: compartir pantalla en una videollamada para que el cliente siga con la vista y el oído, y aplicar sus correcciones en el momento.
- Dónde: `src/lib/kb-reader-*.ts`, `src/lib/kb-reading-marks.ts`, `src/hooks/useKbReader.ts`, `src/components/kb/KbReader*.tsx`, `KbFolderReader.tsx`, `app/api/kb/[id]/suggestions/route.ts`.
- Resultado y límites: `02-DOCS/wiki/sdd/verifications/lector-voz-presentacion-2026-12-29.md`.
- Aprendido: `requestSubmit()` envía aunque el botón esté bloqueado. Todo guardado lanzado con Intro necesita su propio freno.
- Aprendido: el compilador de CSS no entiende `::highlight`; esas reglas van en un `<style>`.
- Siguiente: que la dueña lo pruebe en una llamada real; después, publicar.
- Después: «Escuchar» abre en pausa, a petición de la dueña (`src/hooks/useKbReader.ts`). Comprobado en el navegador: no suena nada hasta pulsar «Leer».
- Después: el clic derecho en la presentación abre un menú (leer desde aquí, corregir esta frase, editar en el documento) y pausa la voz mientras se elige (`src/components/kb/KbReaderMenu.tsx`). Comprobado en el navegador con ratón y teclado; sin probar en un teléfono.
