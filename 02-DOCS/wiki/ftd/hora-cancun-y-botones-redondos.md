---
author: Noeli
branch: main
status: done
---

# Hora de Cancún en los avisos y botones que siguen el ajuste de esquinas

## Intent
1. Los avisos de WhatsApp mostraban otra hora, no la de Cancún.
2. Con «Esquinas: Redondo» en Apariencia, los botones apenas se redondeaban (16px); la dueña quiere botones redondos.

## Causa de la hora equivocada
La organización tiene `America/Cancun`, pero varios avisos no la usaban:
- Nuevo lead con cita (formularios): `toLocaleString` sin zona, así que salía la hora del servidor (UTC, 5 horas más).
- Cita agendada desde un enlace público (tipo de cita y enlace del deal): usaban la zona del visitante, o Ciudad de México si no había (1 hora menos).
- Resumen diario: fecha y horas sin zona (UTC).
- Recordatorios de contenido: si la organización no tuviera zona, caían en Ciudad de México.

## Scope
- Nuevo `src/lib/notify-time.ts` (+ prueba): formatea fecha y hora en la zona de la organización; sin zona o con una inválida, Cancún.
- `app/api/public/forms/[id]/submit/route.ts`: WhatsApp, correo a la dueña y avisos extra en la zona de la organización.
- `app/api/public/appointment-types/[id]/book/route.ts` y `app/api/public/book/[token]/submit/route.ts`: WhatsApp y tarea de la dueña en la zona de la organización. El correo al invitado sigue en su zona.
- `src/lib/digest.ts`: fecha y horas del resumen en la zona de la organización.
- `src/lib/content-reminders.ts`: respaldo en Cancún.
- `src/lib/appearance.ts` / `appearance-css.ts` (+ prueba): radio propio de botón; en «Redondo» vale 999px y se aplica a todo `<button>` con esquina de control y a los enlaces con aspecto de botón (`crm-press`). Quedan fuera filas de menú, listas, pestañas y filas alineadas a la izquierda.

## Checklist
- [x] Prueba: 16:30 UTC sale como 11:30 (Cancún), no 16:30 ni 10:30.
- [x] Prueba: los radios distintos de «Redondo» no cambian los botones.
- [x] Navegador con «Redondo»: botones de /clientes a 999px; en /pipeline, /cotizaciones/nueva, /contacts, /tasks, /settings y /contenido ningún botón alto quedó en píldora.
- [x] `npm test` en verde.

## Límites
- No se envió ningún WhatsApp real: la hora se probó con el formateador.
- Los avisos ya enviados no cambian.

## Agendar desde la ficha del deal (hecho después)
- `DealDetailClient`: los horarios se piden con la zona del dispositivo, la misma con que se pintan (antes, fija en Ciudad de México).
- `app/api/deals/[id]/appointments`: la cita se guarda con la zona de la organización (antes, fija en Ciudad de México).
- `/availability`: una disponibilidad nueva empieza en Cancún.
- Datos revisados (solo lectura): la disponibilidad de Noxy Digital ya está en Cancún; las 9 citas guardadas también.

## Next
Nada pendiente.
