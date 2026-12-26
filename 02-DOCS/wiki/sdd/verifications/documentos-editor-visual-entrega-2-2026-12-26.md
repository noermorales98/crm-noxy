---
type: verification
title: Verificación — documentos-editor-visual, entrega 2 — 2026-12-26
description: Control del editor visual de Docs, con lo comprobado y lo que falta.
tags: [sdd, verification]
timestamp: 2026-12-26T22:30:00Z
topic: sdd
slug: documentos-editor-visual
source_state: f5dc6a3e (dirty, con la entrega 2 encima; es lo que se guardó en el commit siguiente)
---

# Verificación — documentos-editor-visual, entrega 2 — 2026-12-26

## Control
- `npm test`: 2518 en verde, 0 fallos, 24 saltadas (las de base de datos).
- `kb-trash.db.test.ts` y `kb-image.db.test.ts` contra MySQL temporal, una tras otra: 25 de 25. A la vez chocan, porque comparten base: usar `--test-concurrency=1`.
- `tsc --noEmit`: 0 errores.
- `eslint .`: 484 errores, los mismos que antes.
- `next build`: compila.
- 20 000 documentos al azar leídos, cambiados y escritos: 0 fallos.

## Criterios de la entrega 2
- [x] Abrir y cerrar no cambia texto ni fecha: navegador y `kb-sheet.test.ts`.
- [x] Lo que el editor no reconoce queda idéntico: `kb-doc-markdown.test.ts`.
- [x] Negrita, título, lista, tabla y enlace se ven con formato: navegador y `kb-sheet.test.ts`.
- [ ] Imagen subida por enlace y en PDF: rutas, permisos y dibujo del PDF probados; **la subida real en pantalla no**. El servidor del 3000 arrancó antes de este cambio y hay que reiniciarlo.
- [x] 375 px sin desplazamiento horizontal, en Docs y en el enlace de edición.

## Pedido al probar
- [x] Página blanca completa, sin hoja; columna de 900 px con 708 de texto. A 375, 900 y 1440 px.
- [x] PDF en tamaño carta.

## Revisión
Tres revisores: seguridad, funcionamiento y pruebas. Corregido lo que encontraron, salvo lo de abajo. Las correcciones no pasaron una segunda ronda.

## Capas no ejecutadas
- **SUSTITUIDA** — IA sobre un párrafo: el modelo respondió 502 en la base de prueba; se simuló la respuesta. No comprueba el texto del modelo.
- **SUSTITUIDA** — pegar desde Word y Notion: con HTML de ejemplo, no desde los programas.
- **HERRAMIENTA-AUSENTE** — arrastrar una imagen, proyecto público con imagen y tema Medianoche: sin recorrer en pantalla.

## Límites aceptados
- Sin tope del total de imágenes por organización; 4 MB por imagen. Solo suben personas con acceso a Docs; por un enlace se ven, no se suben.
- Una imagen dentro de una celda sale en el PDF con su descripción, no dibujada.
- Una imagen pegada desde Google Docs apunta a una dirección temporal de Google.

## Antes de desplegar
- Revisión de una persona: toca enlaces públicos.
- Aplicar `prisma/sql/kb-trash-meetings.up.sql` y `prisma/sql/kb-images.up.sql`.

## Cómo volver atrás
- Revertir el commit y aplicar `prisma/sql/kb-images.down.sql`, que borra las imágenes subidas. El texto de los documentos sigue siendo Markdown.

## Veredicto: pendiente
Falta subir una imagen de verdad.
