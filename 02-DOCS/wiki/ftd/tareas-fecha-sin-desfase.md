---
author: Noeli
branch: main
status: in-progress
---
# Fechas de tareas sin desfase de un día (Q3)

## Intent
Las tareas creadas con solo fecha se guardan como medianoche UTC (`new Date('YYYY-MM-DD')`). En America/Cancun (UTC−5) esa hora cae en el día anterior, así que varias pantallas las muestran un día antes y las dan por vencidas la tarde anterior. «Hoy» ya se corrigió (`taskDayKey`, commit 96cfaa6); falta el resto.

## Scope
Dentro:
- `app/api/sidebar/summary/route.ts`: tareas vencidas/de hoy de la barra lateral.
- `app/tasks/page.tsx`: chip de fecha y «Vencida».
- `src/components/ProjectTasksView.tsx` y `src/components/PublicProjectTasksView.tsx`: mismo chip.
- Una función compartida y probada para «día de la tarea» y la etiqueta del chip.

Fuera: cambiar cómo se guarda `dueDate`, migrar datos, tareas con hora (siguen en la zona horaria).

## Checklist
- [x] Helper compartido con test (rojo → verde): una tarea de solo fecha es su día de calendario en cualquier zona; una con hora usa la zona. `src/lib/task-due.ts`; «Hoy» (`today.ts`) ahora usa el mismo.
- [ ] Barra lateral: una tarea de solo fecha de hoy cuenta como «hoy», no como vencida (test o comprobación contra la BD local).
- [ ] Tareas y tareas de proyecto: el chip muestra el día guardado y «Vencida» solo desde el día siguiente (navegador, BD local).
- [x] `rsc risk` + revisor si tier ≥ 1; tests, tsc, build.

## Evidence
- Rojo: `node --test src/lib/task-due.test.ts` → 7 fallos por aserción (stub). Verde: 7 pass / 0 fail.
- `npm test`: 1565 pass / 0 fail. `tsc --noEmit`: 0 errores. `npm run build`: exit 0.
- `rsc risk`: tier 1. Revisor fresco (ronda 1): pass. L288 (question: una tarea con hora real a las 00:00Z —cita reservada a las 19:00 en Cancún— se lee como solo fecha) → intentional, límite conocido de la regla, igual que en «Hoy». L289 (nit: dos llamadas por fila en ProjectTasksView) → intentional.
- Seguridad: sin cambios de entrada, permisos ni secretos; no aplica escaneo específico.

## Next
Comprobar en el navegador (BD local, puerto 3001) la barra lateral y el chip de Tareas con las tareas `qa-q3-*` (ayer, hoy, mañana); luego borrarlas y hacer commit.
