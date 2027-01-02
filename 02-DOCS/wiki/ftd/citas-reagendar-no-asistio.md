---
author: Noeli
branch: main
status: in-progress
---

# Citas: reagendar una «No asistió» la devuelve a Próximas

## Intent
Al mover a una fecha futura una cita marcada «No asistió», debe volver a «Confirmada» y salir en «Próximas». Antes cambiaba la fecha pero conservaba el estado, y la lista la dejaba en «Anteriores».

## Scope
- `statusAfterReschedule` en `src/lib/appointment-groups.ts`, usada por `PATCH /api/appointments/[id]` y por `update_appointment` del MCP.
- Vale también para las completadas. Si la petición trae un `status`, manda ese.
- Fuera: las canceladas (se reactivan con «Reactivar cita») y las citas ya reagendadas antes de este arreglo, que se corrigen con «Reabrir cita».

## Checklist
- [x] Mover a futuro confirma de nuevo la cita.
- [x] Corregir una fecha pasada o editar otros campos conserva el resultado.
- [ ] Comprobado en la app.

## Evidence
- 2027-01-02, `npm test`: 2646 pasan, 0 fallan, 24 omitidas. `tsc --noEmit`: 0 errores.
- `eslint`: 1 error en `route.ts` (`any` en el DELETE), anterior a este cambio.
- `npm audit`: 33 avisos en dependencias; este cambio no toca dependencias.
- No ejecutado: `next build` y la prueba en la app (servidor y MySQL locales apagados).
- Cómo deshacer: `git revert` del commit; no hay migraciones.

## Next
Comprobar en la app y desplegar.
