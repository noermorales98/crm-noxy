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
- [ ] Helper compartido con test (rojo → verde): una tarea de solo fecha es su día de calendario en cualquier zona; una con hora usa la zona.
- [ ] Barra lateral: una tarea de solo fecha de hoy cuenta como «hoy», no como vencida (test o comprobación contra la BD local).
- [ ] Tareas y tareas de proyecto: el chip muestra el día guardado y «Vencida» solo desde el día siguiente (navegador, BD local).
- [ ] `rsc risk` + revisor si tier ≥ 1; tests, tsc, build.

## Evidence
(pendiente)

## Next
Escribir el test rojo del helper.
