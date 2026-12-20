---
author: Noeli
branch: main
status: done
---
# Citas: los 6 P1 de la crítica de impeccable

## Intent
La crítica de `/appointments` (23/40, `.impeccable/critique/2026-12-20T05-27-11Z__app-appointments-page-tsx.md`) dejó 6 hallazgos P1. La dueña pidió resolverlos y respondió: abrir en «Próximas» (F1) y, al cancelar, borrar el evento de Google y ofrecer aviso por correo (F9).

## Scope
- En: F1 pestaña inicial, F2 subtítulo con hoy y siguiente cita, F4 aviso «Falta registrar resultado» con «Se hizo» / «No asistió» (estado nuevo `NO_SHOW`), F6 búsqueda y ventana de 90 días, F9 cancelar honesto, F19 objetivos de 44 px (también los enlaces de teléfono y correo, F20).
- Fuera: los P2 y P3 de la crítica. Sin navegador (la dueña lo pidió): solo pruebas y lectura.

## Checklist
- [x] F1: `useState<AppointmentTab>("upcoming")`. Prueba: `appointments-p1-contract.test.ts`.
- [x] F2: `todaySummary` (puro) → «2 citas hoy · siguiente a las 1:00 p.m. con Ana». Prueba: `appointment-groups.test.ts`.
- [x] F4: chip `warn`, botones en la fila, `NO_SHOW` en la API, en «Anteriores» y con etiqueta. Pruebas: `needsResult`, `NO_SHOW`.
- [x] F6: `searchAppointments` sin acentos; API `?from=`; ventana de 90 días con botón «Cargar citas de hace más de 90 días»; pestañas con «+» mientras la ventana es parcial.
- [x] F9: PATCH a `CANCELLED` borra el evento y olvida `googleEventId`; con `notifyGuest` y correo válido envía el aviso (`appointment-cancel-email.ts`); reactivar vuelve a crear el evento; DELETE también borra el evento. Casilla «Avisar a X por correo» (nunca marcada de inicio) vía `confirmDetailed` en `ConfirmContext`. El texto dice qué pasa y, sin correo, que hay que avisar por otro medio.
- [x] F19/F20: cerrar el diálogo `size-11 lg:size-9`, volver del detalle `size-11 lg:size-8`, enlaces tel/correo `min-h-11 lg:min-h-0`.

## Evidence
- `npm test`: 2094 pasan, 0 fallan. `tsc` sin errores. eslint 581 (igual que antes). `rsc risk`: tier 1.
- Sin verificación en pantalla (petición de la dueña). Sin migración: `status` es texto, no enum.
- Decisión: un correo cuenta como enviado aunque falten las credenciales SMTP en local (`sendEmail` lo da por bueno); en producción sí hay SMTP.
- Revisor de contexto limpio: 2 medios y 3 bajos, todos aplicados: borrado de Google esperado y el id solo se olvida si se borró (`deleteGoogleCalendarEvent` devuelve boolean; la respuesta trae `googleRemoved`); `replyTo` del correo = quien cancela; «No asistió» también en detalle de cita, cliente, contacto y deal; toast de aviso en `warning`; contador de petición contra respuestas viejas. Queda sin cambio: citas futuras con NO_SHOW siguen bloqueando horario (igual que COMPLETED).

## Next
Nada pendiente. Sin push hasta que la dueña lo pida.
