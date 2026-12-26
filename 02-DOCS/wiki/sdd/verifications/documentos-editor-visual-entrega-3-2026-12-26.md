---
type: verification
title: Verificación — documentos-editor-visual, entrega 3 — 2026-12-26
description: Control de gráficos, recuadros y diagramas de Docs, con lo comprobado y lo que falta.
tags: [sdd, verification]
timestamp: 2026-12-26T21:50:00Z
topic: sdd
slug: documentos-editor-visual
source_state: 645443cb (dirty, con la entrega 3 encima, sin commit)
---

# Verificación — documentos-editor-visual, entrega 3 — 2026-12-26

## Control
- `npm test`: 2551 en verde, 0 fallos, 24 saltadas (las de base de datos; esta entrega no toca la base).
- `tsc --noEmit`: 0 errores. `eslint` de los ficheros tocados: 0 errores.
- `next build`: compila.

## Criterios de la entrega 3
- [x] Gráfico con tabla pequeña y barras, líneas o dona; un dato que no es número se señala en su celda: navegador y `kb-visual.test.ts`.
- [x] Gráfico, recuadro y diagrama se ven dibujados en el CRM y por enlace compartido: navegador.
- [x] Se ven en el PDF: generado con la misma función de la app y mirado hoja a hoja, también partido entre hojas. El botón de descarga no se pulsó.
- [x] 375 px sin desplazamiento horizontal, en lectura por enlace, editor y ventana de edición; tema Medianoche.
- [x] Abrir, editar y cerrar sin guardar no cambia texto ni fecha: comparado en la base local.
- [x] Lo que no se entiende (otro Mermaid, un gráfico mal escrito) sigue siendo código idéntico: `kb-doc-markdown.test.ts`.
- [x] Poner, cambiar, deshacer, borrar y recuperar: navegador y `kb-doc-editor.test.ts`.

## Revisión
Dos revisores: funcionamiento y seguridad. Corregido todo lo que encontraron, con prueba para lo principal:
- Si el documento cambiaba con la ventana abierta, podía guardarse en otro dibujo.
- Textos preparados a propósito colgaban la página de quien abría el enlace, y el servidor al buscar o enviar a Notion.
- Se podían poner más flechas de las que se leen. Marcos vacíos o sin color en el PDF. Gráficos dentro de un recuadro, crudos en Notion.

Las correcciones no pasaron una segunda ronda de revisores.

## Capas no ejecutadas
- **HERRAMIENTA-AUSENTE** — envío real a Notion y «Mejorar» con IA sobre un documento con gráficos: no probados. A la IA solo se le pide que no toque esos bloques.
- **HERRAMIENTA-AUSENTE** — pegar desde Excel o Google Sheets de verdad: probado con texto de ejemplo.

## Límites aceptados
- Una sola serie por gráfico; 24 datos en barras y dona, 60 en líneas. 40 pasos y 80 flechas por diagrama.
- Con muchos caminos a la vez, el diagrama se desplaza dentro de su marco en el teléfono.
- En Notion, un gráfico llega como tabla con sus datos.
- En el PDF, el rótulo de un recuadro puede quedar solo al pie de una hoja si lo primero de dentro es un dibujo que no cabe.

## Antes de desplegar
- Revisión de una persona: toca enlaces públicos.
- Sin cambios de base de datos en esta entrega. Siguen pendientes los dos SQL de las entregas 1 y 2.

## Cómo volver atrás
- Revertir el cambio. Los documentos siguen siendo Markdown: los dibujos se verían como código y los recuadros como citas.

## Veredicto: pendiente
Falta la prueba de la dueña y la revisión humana de los enlaces públicos.
