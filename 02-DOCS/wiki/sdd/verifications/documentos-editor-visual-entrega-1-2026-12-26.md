---
type: verification
title: Verificación — Documentos, entrega 1 (orden) — 2026-12-26
description: Qué se comprobó de la entrega 1 antes de guardarla en local, y qué falta para subirla.
tags: [sdd, verification, documentos]
timestamp: 2026-12-26T20:00:00Z
topic: sdd
slug: documentos-editor-visual
source_state: 311d2789 (dirty)
---

# Verificación — Documentos, entrega 1 — 2026-12-26

## Control
- `npm test` → 2435 en verde, 0 fallos, 21 saltadas (las de base de datos, que se pasan aparte).
- `kb-trash.db.test.ts` contra una base MySQL temporal → 22 de 22.
- `tsc --noEmit` → 0 errores. `next build` → compila.
- `eslint` → 477 errores, todos anteriores (tope 621).

## Criterios de la entrega 1
- [x] En navegador, base local, 1280 y 375 px: subir con archivos no válidos, sugerencia, borrar conservando y con todo, Deshacer, papelera, recuperar con el enlace apagado, guardar una cita en Reuniones sin la nota privada, abrir la ya guardada, documentos del cliente, corte de red.
- [x] Con pruebas: juego de sugerencias, visible por proyecto público, limpieza a los 30 días, nota con su documento en la papelera.
- [ ] Una persona sin permiso de Citas no ve «Guardar en Docs»: sin prueba automática ni recorrido.
- [ ] Crear un documento desde la ficha del cliente: se vio la lista, no se pulsó «Nuevo documento».

## Capas no ejecutadas
- **HERRAMIENTA-AUSENTE** — auditoría de dependencias: no se pasó; esta entrega no añade ninguna.
- Segunda ronda de los revisores sobre las correcciones: no hecha.
- Revisión humana de lo que toca enlaces públicos: no hecha.

## Volver atrás
`git revert` del commit y, después, `prisma/sql/kb-trash-meetings.down.sql` (se pierde el estado de la papelera).

## Veredicto: NO LISTA PARA SUBIR
Vale para un commit local. Antes de subir: los dos criterios abiertos, la revisión humana y aplicar `kb-trash-meetings.up.sql` en producción.
