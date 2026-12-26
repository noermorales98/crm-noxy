---
type: verification
title: Verificación — documentos-editor-visual, entrega 1 — 2026-12-26 (r2)
description: Segundo control de la entrega 1, tras la segunda revisión y sus correcciones.
tags: [sdd, verification]
timestamp: 2026-12-26T20:15:00Z
topic: sdd
slug: documentos-editor-visual
source_state: f58cd7c5 (dirty, con las correcciones de la ronda 2 y el ajuste de sincronización)
---

# Verificación — documentos-editor-visual, entrega 1 — 2026-12-26 (r2)

Sigue a [[documentos-editor-visual-entrega-1-2026-12-26]].

## Control
- `npm test`: 2453 en verde, 0 fallos, 23 saltadas (las de base de datos).
- `kb-trash.db.test.ts` contra MySQL temporal: 24 de 24.
- `tsc --noEmit`: 0 errores.
- `eslint .`: 484 errores, los mismos que en `f58cd7c5` medido igual. Ninguno nuevo.
- `next build`: compila.

## Lo que quedaba abierto
- [x] Sin Citas no se guarda ni se lee una nota en Docs: 403 al leer y al guardar; la cita no abre.
- [x] Con Citas y sin Docs tampoco: 403, sin botón y sin lista de documentos en el cliente.
- [x] «Nuevo documento» desde un cliente: queda relacionado y sale en su lista.
- [x] Correcciones de la segunda revisión: detalle en `02-DOCS/raw/worklog/2026-12-26-documentos-orden.md`. 16 roturas provocadas, 16 detectadas.

## Cómo volver atrás
- `git revert` del commit de correcciones; no toca la base de datos.
- La entrega entera: revertir también `f58cd7c5`. `prisma/sql/kb-trash-meetings.down.sql` deshace las columnas.

## Capas no ejecutadas
- **SUSTITUIDA** — pantallas: recorrido a mano en el navegador y pruebas que leen el código. No detectan una regresión visual futura.
- **HERRAMIENTA-AUSENTE** — cobertura: no hay umbral configurado; no se midió.

## Hallazgos sin corregir
- Guardar una cita: el aviso de quién la verá se calcula al abrir la ventana, no al pulsar «Guardar».
- Crear una página dentro de una carpeta visible desde fuera avisa después de crearla (nace vacía; ya pasaba).

## Veredicto: NO LISTA PARA SUBIR
El código pasa el control. Falta, antes de desplegar:
1. Que una persona revise lo que toca lo público.
2. Una revisión independiente de las últimas correcciones.
3. Aplicar `kb-trash-meetings.up.sql` en producción antes del despliegue.
4. Confirmar que el cron `auto-archive` está dado de alta.
