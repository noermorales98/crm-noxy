---
author: Noeli
branch: main
status: done
---
# Detalle de cita: mejoras de UI y UX (crítica 23/40)

## Intent
La dueña pidió criticar con impeccable una cita individual y mejorar su UI y UX. Crítica en
`.impeccable/critique/2026-12-20T06-40-00Z__app-appointments-id-page-tsx.md`.

## Scope
Dentro: F1, F3, F4, F6, F7, F9, F13, F15, F16, F17, F18, F20, F23, F27; F2 en parte (fecha legible y aviso de vencida);
F5 en parte (enlace «Unirse» si el lugar es una URL; vacío distinto para una cita futura).
Fuera (otra ronda): F2 entero (editar antes de aceptar), F8, F10, F11, F12, F14, F19, F21, F22, F24, F25, F26.

## Checklist
- [x] F1 título «Sugerencias · N» y, en móvil, salto «N sugerencias por revisar» bajo las pastillas — contrato
- [x] F3 pastillas enlace y botones de la barra ≥ 44 px en móvil — contrato
- [x] F4/F27 notas con colores del tema (claro y oscuro) — contrato + vista en oscuro
- [x] F6/F7 títulos de sección legibles y medida ≤ 70ch — contrato
- [x] F9 lo aceptado enlaza a lo creado — contrato
- [x] F13/F15/F16 sugerencias por tipo, sin primarios repetidos, «Entendido» — contrato
- [x] F17/F2 fechas es-MX y «ya pasó» — prueba unitaria
- [x] F18 reintentar en notas y sugerencias — contrato
- [x] F20 espacio para el asistente flotante — contrato
- [x] F23 meta de la nota corta — contrato
- [x] F5 «Unirse» y vacío de cita futura — prueba unitaria + contrato

## Evidence
- `npm test`: 2116 pasan, 0 fallan (nuevos: `src/lib/appointment-detail.test.ts`, `src/components/appointment-detail-ui-contract.test.ts`).
- `tsc` limpio; eslint 581 (sin cambios); `rsc risk --base HEAD` → tier 1.
- En :3000 (cita de ejemplo): escritorio con grupos «Tareas · 4», «Vencía el 19 dic» en rojo, «Entendido»; móvil con salto
  «5 sugerencias de la IA por revisar» y todos los toques de 44 px (pastillas 32 + 6 + 6).
- Tema oscuro: al cambiar los tokens del marco, el texto, los títulos y los enlaces de las notas los siguen (antes, #37352F fijo).
- Revisor de contexto limpio: sin hallazgos graves; 2 medios y 5 bajos, aplicados: «Unirse» solo en cita confirmada sin terminar y
  con el dominio a la vista; una cita sugerida con fecha pasada no ofrece «Agendar cita»; Recomendación aceptada = «Leída»;
  el día de la nota se muestra si no es el de la cita; `--kb-bg` sigue el tema; una cita cancelada futura no promete notas;
  el recuento se reinicia al cambiar de cita; `formatDueDate` rechaza días imposibles.
- Aceptado: «ya pasó» usa la fecha del navegador y el servidor la de la organización; el aviso es orientativo.

## Next
Nada pendiente de esta ronda. Sin push hasta que la dueña lo pida. Siguiente ronda posible: F2 entero, F8, F10–F12, F14, F19, F21, F22, F24–F26.
