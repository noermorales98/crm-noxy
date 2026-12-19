---
author: Noeli
branch: inicio-agenda-f8
status: done
---
# Inicio · el widget de Google Calendar ya no repite las piezas de contenido (F8 de la critique)

## Intent
El widget «Google Calendar: próximos eventos» lista también los eventos que el CRM crea en Google Calendar por cada pieza de contenido. Esas piezas ya aparecen arriba en «Hoy» y en Contenido, y el widget las manda a Citas: dos listas para lo mismo con destinos distintos.

## Scope
Dentro:
- Los eventos que corresponden a una pieza de contenido (su `googleEventId` está en `ContentItem` de la organización) se excluyen del widget; el límite de 6 se aplica después de excluir.
- Título de la tarjeta: «Agenda» (ya no «Google Calendar: próximos eventos»).
- Helper puro `withoutKnownEvents` probado.
Fuera, con motivo: cambiar el nombre del widget en el selector (`label`), para no alterar lo que ya tienen guardado; enlazar a la pieza (excluirlas es más simple y ya se llega a ellas desde «Hoy»).

## Checklist
- [x] Test rojo: `withoutKnownEvents` y contrato del fetcher/título.
- [x] Implementación.
- [x] `rsc risk`, revisor fresco si tier ≥ 1, tests, tsc, build.
- [x] Navegador: no verificado (ver Evidence).

## Evidence
- Rojo por aserción: 3 fallos del helper (con stub) y 2 del contrato (fetcher y título); luego verde.
- `npm test`: 1679 pasan, 0 fallan (una ejecución dio un fallo suelto en `vault-crypto`, ajeno a este cambio; pasa sola en main y en el worktree y la suite entera pasó dos veces seguidas). `tsc --noEmit`: exit 0. `npm run build`: exit 0 (dos veces).
- `rsc risk`: tier 1. Revisor fresco (ronda 1, `inicio-agenda-f8/F8`): 0 blockers, 3 nits. L1 fixed (el contrato exige `organizationId` en el `where`), L2 fixed (la consulta lleva `.catch(() => [])`: si falla, el widget sigue con las piezas incluidas en vez de tumbar Inicio), L3 parked (`maxResults: 100` de `listGoogleCalendarEvents` ya existía; solo afecta con más de 100 eventos en 14 días).
- Mutantes del contrato, todos detectados: sin `organizationId`, sin `.catch`, sin `withoutKnownEvents`, recortar a 6 antes de excluir. Un primer intento de mutantes no valía (el test ya estaba rojo por un salto de línea en `.findMany`); se arregló el regex y se repitió.
- No verificado en navegador: el servidor local no autentica la API (falta el secreto de auth en `.env.local`), y además necesita Google Calendar conectado. Cubierto por tests de contrato y del helper, no por una captura.

## Next
Fusionar `inicio-agenda-f8` en main local cuando la persona lo diga. Después: F13–F17, P3, `/impeccable polish`, repetir critique y audit.
