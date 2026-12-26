---
author: Noeli
branch: main
status: in-progress
---
# Las notas privadas de una cita no llegan a la IA

## Intent
Las notas privadas de Granola solo las ven el dueño y los administradores, en la cita. El asistente se las daba a cualquiera con permiso de citas y de asistente que lo abriera sobre esa cita.

## Scope
La spec [[granola-citas]] («Lo que lee la IA») ya decía que ese campo nunca llega a la IA. Se incumplía en dos sitios:
- `src/lib/ai-context-modules.ts`: el registro abierto que lee el chat.
- `src/lib/followup-service.ts`: el borrador automático del correo de seguimiento, que usaba ese mismo texto.

Vale para todos, también para el dueño: así un cambio de rol o un camino nuevo no lo vuelve a abrir. Quien administra las sigue viendo en la cita.

## Checklist
- [x] El asistente y el seguimiento dejan de pedir el campo — prueba: `src/lib/private-notes-contract.test.ts`; falló antes del arreglo con esos dos ficheros
- [x] Un fichero nuevo que lea notas privadas, o notas sin decir qué columnas, rompe la prueba
- [x] La prueba también falla si la cita deja de vaciarlas para quien no administra, o si un paso arrastra su nota entera (dos mutantes detectados)
- [x] `npm test` 2434 en verde, 0 fallos, 21 saltadas · tipos y estilo sin errores
- [x] Revisión independiente (`rsc risk`: nivel 1): ninguna fuga; dos huecos de la prueba, cerrados
- [ ] Verlo con un modelo real y una cita con notas privadas

## Efectos
- Una cita con solo notas privadas, sin resumen, ya no genera correo de seguimiento.
- Los chats y borradores guardados antes no se tocan: pueden citar algo de esas notas.
- El resumen que escribe Granola puede reflejar lo anotado en privado; no se puede separar.

Volver atrás: `git revert`; no hay migraciones.

## Next
Guardado en un commit local. Que Noeli decida cuándo se sube.
