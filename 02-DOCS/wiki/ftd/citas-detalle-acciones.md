---
author: Noeli
branch: main
status: done
---
# Detalle de la cita: acciones y descripción (F8 y F15 de la crítica)

## Intent
La dueña notó que `/appointments/:id` no había mejorado y pidió aplicar con impeccable lo que la crítica (`.impeccable/critique/2026-12-20T05-27-11Z__app-appointments-page-tsx.md`) decía del detalle: F8 (no se podía editar, reprogramar, completar ni cancelar desde el detalle) y F15 (la descripción aparecía sin título y con tres nombres para dos cosas).

## Scope
- En: acciones de la cita en el menú ⋯ del detalle, aviso «Esta cita ya pasó» con «Se hizo» / «No asistió», pastilla de estado como aviso, título «Descripción», y un solo lugar para las acciones de estado (hook + función pura) que comparten lista y detalle.
- Fuera: rediseño del panel de notas y de sugerencias. Sin navegador (petición de la dueña).

## Checklist
- [x] `statusActionsFor` (puro): qué acciones de estado tiene una cita según su momento. Prueba en `appointment-groups.test.ts`.
- [x] `useAppointmentStatus`: cambiar estado, cancelar (casilla de aviso) y eliminar; la lista lo usa sin cambiar comportamiento.
- [x] Detalle: menú ⋯ con grupo «Cita» (Editar o reprogramar, estado, Eliminar cita en rojo, que vuelve a la lista) y grupo «Notas y enlace».
- [x] Detalle: aviso «Esta cita ya pasó. ¿Cómo terminó?» con «Se hizo» / «No asistió»; pastilla «Falta registrar resultado» en tono de aviso.
- [x] Detalle: la recarga tras un cambio no vuelve a mostrar el esqueleto.
- [x] F15: «Descripción» con título (12 px) sobre el bloque, igual que el campo del diálogo; en la lista «Abrir cita, notas y sugerencias» pasa a «Abrir la cita».

## Evidence
- `npm test`: 2100 pasan, 0 fallan. `tsc` limpio. eslint 581. `rsc risk`: tier 1.
- Sin verificación en pantalla (la dueña pidió no usar el navegador por ahora).
- Revisor de contexto limpio: lista sin regresiones; 1 medio y 2 bajos, aplicados: el foco vuelve al botón «Más acciones» al elegir una opción (y el diálogo lo devuelve ahí al cerrarse), tras «Se hizo» / «No asistió» el foco pasa a las pastillas de la cita, y abrir otra cita pasa por el esqueleto en lugar de mostrar la anterior.
- Cambios de texto que trae compartir las acciones: una cita pasada sin resultado ofrece «Se hizo» / «No asistió» en vez de «Marcar como completada»; reabrir una completada dice «Cita reabierta.».

## Next
Nada pendiente. Sin push hasta que la dueña lo pida.
