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

## Revisión — 2026-12-20
- revisor de código (tier 1): 4 should-fix aplicados (menús fuera de pantalla en móvil, «Después» invisible en cita futura mientras la IA trabaja o falla, error leído como «vacío», «sin pasos» con próxima sesión pendiente) + nits (foco al alternar nota, h4, altura de datos, etiquetas, estado entre citas).
- revisión de acabado impeccable: aplicados 1 (cabecera y cuerpo en la misma columna), 2 («Cuándo» sin recorte en móvil), 3 (cita futura sin sesiones ajenas ni «Sincronizar»), 4 (índice como texto, sin cuentas), 5 (anillo con punto / palomita), 7 (fuente nombrada), 8 parcial (disparadores y «Agregar» con `buttonClass`).
- pendiente: 6 («N ya decididas» en la fila del título), movimiento al agregar en bloque, botones de texto (quiet/link/read) sin variante «ghost» en `Button`, nota de preparación que hoy cae en «Reunión», oscuro sin captura real (por código solo tokens).
- verificado: npm test 2126/0 · tsc limpio · eslint 581 (base) · 390 px: menús dentro de pantalla (16–336, 54–374) y 0 objetivos < 44 px.
