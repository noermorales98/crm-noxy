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

## Modo oscuro — 2026-12-20 (commit 96c9e4e)
- causa: la hoja `[data-crm-sheet]` usaba `#FFFFFF` fijo; si los colores del tema llegaban oscuros antes que el atributo de apariencia, la página quedaba blanca bajo tarjetas oscuras.
- arreglo: hoja con `--color-surface-elevated` (blanco en los 18 temas claros); botón secundario con velo del color de texto en oscuro (`crm-btn-secondary`); sección abierta del índice en texto principal y subrayada.
- verificado: contraste de texto en oscuro real sin elementos bajo AA; claro sin cambio (hoja blanca, botones igual). Revisor tier 1: Approved.

## Revisión 2 — tres columnas — 2026-12-20
- petición: «mejor aplica un diseño parecido a esto en escritorio»; elegido el diseño de tres columnas; preparación en la columna de datos; color del tema.
- hecho: cabecera fina (volver, título, «Preguntar a la IA», «Más»); `AppointmentInfoCard` (datos, estado, descripción/preparación, «¿Cómo terminó?», editar); nota con chips y secciones plegables; «Siguientes pasos» con grupos, próxima sesión, «Agregar las N tareas» en el título del grupo, «Sugerir pasos» con modelo en el título y «N ya decididas» al pie. Se quitan el riel y `NextSessionCard`.
- verificado en :3000: 1440 claro y oscuro; chip lleva a su sección; cita futura; 375 px una columna (datos, pasos, nota), 0 objetivos < 44 px, menús dentro de pantalla (16–359) y en escritorio.
- controles: npm test 2125/0 · tsc limpio · eslint 581 (base) · rsc risk tier 1.
- revisor tier 1: 2 should-fix aplicados (pie de «Siguientes pasos» bajo el asistente flotante; «Sugerir pasos» en cita futura con notas) y nits (chips recortan títulos largos, aria-controls solo abierto, sin aria-current en chips, «Descripción» con pista, «Descártala o agéndala a mano.»). Quedan nits: la regla global de 44 px de botones en crm-framed.css anula los `lg:min-h-*` sin `!`; contenedores con scroll sin tabindex.
