---
author: Noeli
branch: inicio-hoy-2
status: done
---
# Inicio — «Hoy» recoge los eventos del día y todas las filas tienen acción (F3, F2)

## Intent
La tercera critique halló que «Hoy» no responde del todo «qué tengo que hacer hoy»: el evento de las 8 PM de Google Calendar aparece en Agenda y no en «Hoy», 3 de 4 filas (contenido atrasado) no tienen acción, y «Próximas citas 1» choca con una Agenda de 6 eventos.

## Scope
Dentro:
- Los eventos de Google Calendar de hoy (los que no han terminado) entran en «Hoy» como citas, sin duplicar piezas de contenido ni citas del CRM ya sincronizadas con Google. Es de mejor esfuerzo: si Google no responde, «Hoy» sigue con lo del CRM.
- Las filas de contenido atrasado y de citas llevan una acción en la columna de acción: «Abrir pieza» / «Abrir cita».
- La tarjeta «Agenda» pasa a «Agenda de Google» para distinguirla de «Próximas citas» (citas del CRM).
Fuera: reprogramar piezas desde «Hoy» (necesita API nueva), contar eventos de Google en la cifra «Próximas citas» (una llamada a Google en un KPI), eventos de todo el día.

## Checklist
- [x] Función pura `todayCalendarEvents`: solo hoy, no terminados, sin ids conocidos. Prueba: tests de comportamiento.
- [x] `loadToday` mezcla esos eventos con las citas, los cuenta en el total y no cae si Google falla. Prueba: tests con consultas simuladas.
- [x] `buildToday` respeta el enlace propio y da `actionLabel` a contenido y citas. Prueba: tests.
- [x] `TodayStrip` pinta la acción como enlace con aspecto de botón. Prueba: contrato.
- [x] Tarjeta «Agenda de Google». Prueba: contrato.
- [x] `npm test`, `tsc`, `build`, `rsc risk`, revisor fresco, comprobación en navegador.

## Evidence
- Rojo por aserción en cada paso (función pura, `buildToday`, `loadToday`, contrato de interfaz); luego verde. Tras la revisión, otros 3 rojos (todo el día, «Ver agenda», paralelismo) y 2 tests más para mutantes que sobrevivían (límite inferior del día, total sumado).
- `npm test`: 1713 pasan, 0 fallan. `tsc --noEmit`: exit 0. `npm run build`: exit 0 con el código final. `rsc risk`: tier 1.
- Mutantes de la lógica nueva, todos detectados: sin `end >= now`, sin límite inferior ni superior del día, sin quitar ids conocidos, sin filtrar todo el día, total sin sumar Google, error de Google que propaga, enlace propio ignorado, etiqueta «Abrir pieza» ausente, «Ver agenda» ausente y llamada a Google en serie.
- Revisor fresco (ronda 1, `inicio-hoy-2/hoy`): 1 blocker, 6 should-fix y 2 nits. L1 fixed (blocker: los eventos de todo el día llegan como fecha sin hora y se parseaban en la zona del servidor; ahora llevan `allDay` y quedan fuera), L2 fixed (Google y CRM en paralelo), L6 fixed (filas de Google: «Ver agenda»), L7 fixed (tests), L3 intentional (un evento que empezó ayer y sigue en curso no sale, igual que las citas del CRM), L9 intentional (el enlace de acción duplica el destino de la fila, solo en escritorio), L4 parked («Ver N más» lleva a /appointments, donde no se listan los eventos de Google), L5 parked (instancias de eventos recurrentes tienen otro id: podría duplicarse una cita del CRM sincronizada de una serie), L8 parked (los eventos de Google se muestran a cualquier rol, igual que la tarjeta «Agenda de Google»).
- Navegador (servidor del worktree en :3006, sesión del usuario, 1280 px): «Hoy» muestra 5 elementos; «Configurar correos de MWold · 20:00» (que antes solo estaba en Agenda) sale ahora con «Ver agenda»; las 3 piezas atrasadas llevan «Abrir pieza»; la tarea mantiene «Marcar hecho»; la tarjeta se llama «Agenda de Google».
- No verificado: eventos de todo el día y de varios días contra Google real (cubiertos por tests con datos simulados); el comportamiento con Google caído o lento en pantalla (cubierto por tests de `loadToday`); móvil (la acción se oculta por debajo de 640 px y la fila entera sigue siendo el enlace).

## Next
Fusionar `inicio-hoy-2` en main local si la persona lo dice. Después, repetir el audit de Inicio. Parqueado: L4, L5, L8; F5–F14 y F18–F21 de la critique.
