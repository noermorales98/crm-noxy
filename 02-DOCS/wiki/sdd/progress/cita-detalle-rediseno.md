---
type: progress
title: Progreso — Rediseño del detalle de una cita
slug: cita-detalle-rediseno
---
# Progreso — cita-detalle-rediseno

## T001–T006 — 2026-12-20
- status: complete
- red/green: `node --test src/lib/note-outline.test.ts` (3 pruebas, verdes); contratos del detalle reescritos para la nueva estructura.
- files: app/appointments/[id]/page.tsx, src/components/AppointmentSuggestions.tsx, src/components/AppointmentMeetingPanel.tsx,
  src/components/appointments/AppointmentHeader.tsx (sustituye AppointmentNavbar + AppointmentInfoPills), src/lib/note-outline.ts
- controls: npm test 2124/0 ✅ · tsc limpio ✅ · eslint 581 (base, sin nuevos) ✅ · seguridad: sin entradas nuevas ni APIs nuevas (no ejecutado escáner)
- risk: tier 1 — un revisor
- evidencia visual: :3000 a 1440 (Después primero, nota resumida con índice, menú «Más») y 390 (una columna, 0 objetivos < 44 px)

## Decision queue
(vacía)
