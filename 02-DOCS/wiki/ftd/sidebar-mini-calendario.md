---
author: Noeli
branch: main
status: done
---

# Sidebar: el mini calendario solo en los calendarios

## Intent
La dueña: el calendario del sidebar «ya no se vuelve a ocultar»; debe salir solo cuando haga falta y en su sección.

## Scope
- Antes salía en **toda** ruta que empezara por `/contenido` (Resumen, Clientes, Redes sociales, Rendimiento, Recordatorios), donde no sirve.
- Regla nueva `isContentCalendarPath` (src/lib/content-month.ts): solo `/contenido/general` y el calendario de un cliente `/contenido/<id>`.
- `ContentMiniMonth` usa la misma regla; antes trataba `/contenido/clientes` como calendario de un cliente.

## Checklist
- [x] Test `content-month.test.ts`; `npm test` 1464 pass, `tsc` 0 errores.
- [x] Navegador (1440×900, clics en el sidebar): Calendario → sí; Resumen, Clientes, Redes sociales, Rendimiento, Recordatorios → no; calendario de un cliente → sí; Tareas → no.

## Next
- «Calendario» puede seguir en «Recientes» de otros modos: es el atajo a lo visitado hace poco, no el mini calendario.
