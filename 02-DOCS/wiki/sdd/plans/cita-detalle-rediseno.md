---
type: plan
title: Plan — Rediseño del detalle de una cita
timestamp: 2026-12-20T09:40:00Z
slug: cita-detalle-rediseno
---
# Plan — Rediseño del detalle de una cita

Spec: [cita-detalle-rediseno](../specs/cita-detalle-rediseno.md) (aprobada). Referencia: `.impeccable/mocks/decision/linea-reunion.html`.

## §0 Restricciones globales
Mundo visual de DESIGN.md sin cambios (tokens, Chip, radios 10/12, sin sombras en reposo). Objetivos ≥ 44 px bajo `lg`.
Sin cambios de API. Textos en español de México. eslint sin errores nuevos (base 581). Foco devuelto al botón del menú.

## Arquitectura
- `src/lib/note-outline.ts`: parte una nota markdown en secciones (título, cuerpo, número de puntos) — puro.
- `useAppointmentSuggestions`: estado y acciones de sugerencias (cargar, generar, decidir, agregar tareas en bloque),
  compartido por la fase «Después» y la tarjeta «Próxima sesión».
- `AppointmentHeader` (reemplaza la barra): volver, título, estado, metadatos con etiquetas, «Sugerir pasos», «Más».
- Página: riel de fases Antes · Reunión · Después; orden según la cita haya pasado o no.
- Notas: tarjeta por nota con primera sección, índice y «Leer nota completa».

## Tasks
| ID | Tarea | Comprobación | Riesgo |
|---|---|---|---|
| T001 | Partir notas en secciones | `node --test src/lib/note-outline.test.ts` | 1 |
| T002 | Hook de sugerencias + agregar en bloque | contrato + tsc | 1 |
| T003 | Fase «Después» y tarjeta «Próxima sesión» | contrato | 1 |
| T004 | Fase «Reunión» resumida con índice | contrato | 1 |
| T005 | Cabecera nueva con metadatos y «Más» | contrato | 1 |
| T006 | Página con riel de fases, futura/pasada | contrato + :3000 | 1 |
| T007 | Todo verde + revisor + capturas | npm test, tsc, eslint, capturas | — |
