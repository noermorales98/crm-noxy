# Correo: responder sin tapar el original, autoguardado y contexto del CRM

## Intención
La segunda crítica de Correo (23/40) dejó un fallo P0 y seis P1. Se arreglan los siete.

## Alcance
- **Barra lateral (P0, todo el CRM)**: entre 1024 y 1100 px faltaban la barra y los controles compactos. Ahora ambos cambian en 1024 px.
- **Responder**: se escribe debajo del correo, con el original a la vista. En móvil ocupa la parte de abajo. Nuevo, reenviar y editar borrador siguen en ventana.
- **Autoguardado**: 1,5 s después de escribir se guarda en Borradores. Cerrar guarda; «Descartar» borra, o devuelve el borrador a como estaba. Si falla, avisa y no cierra.
- **Atrás**: cierra el redactor y deja el correo abierto.
- **Contexto**: contacto, deal abierto y próxima cita de la otra persona; «Crear contacto» y «Crear tarea» (para hoy). Pide permiso de Ventas.
- **IA**: al responder lee el correo original y puede proponer la respuesta sin instrucciones. Pide permiso de Correo.
- **Atajos**: ↑ ↓, C, R, E y /. Se listan con «?».

## Tareas
- [x] Las siete de arriba
- [x] Pruebas de guardado (`draft-saver.test.ts`), personas (`email-people.test.ts`) y contrato de la página

## Evidencia
- Navegador, con escrituras simuladas: guardar, seguir guardando el mismo borrador, Atrás, descartar, fallo de red, envío fallido y correcto, cambiar de correo y de carpeta a medias, IA, atajos.
- Rutas reales en la base local: dos borradores de prueba creados, editados, cambiados de cuenta y borrados.
- Vista a 1440, 1060 y 390 px, sin desborde.
- **Sin probar**: envío real, respuesta real de la IA, autoguardado con adjuntos en el navegador, deal y cita con datos reales (se probaron simulados).

## Límites
- La hora programada no se guarda en el borrador.
- Un borrador de respuesta reabierto después sale sin las cabeceras que lo unen a la conversación (ya pasaba).
- La IA recibe el texto del correo, también si trae datos sensibles.

## Siguiente paso
Enviar una respuesta de prueba a una dirección propia. Después, los P2 de la crítica.
