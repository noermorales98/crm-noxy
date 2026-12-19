---
author: Noeli
branch: inicio-avatar
status: done
---
# Inicio · el saludo muestra el avatar que la persona eligió en su perfil

## Intent
En el perfil se elige un avatar y se guarda en la base de datos (`User.avatar`), pero la cabecera de Inicio seguía mostrando la figura fija por sexo (`/avt.webp` o `/femenino.svg`). Inicio debe mostrar el avatar elegido.

## Evidencia de partida
- El guardado ya existe y funciona: `app/profile/page.tsx` hace `PATCH /api/profile` con `{ avatar }` (validado contra la lista cerrada de `user-avatar.ts`) y llama a `updateSession`; `auth.ts` lleva `avatar` a la sesión; `AccountMenu` ya lo muestra con `UserAvatar`.
- Solo falta Inicio: `DashboardCustomizer.tsx` usa `userAvatarSrc(sexo)` y no mira `session.user.avatar`.

## Scope
Dentro: el avatar de la cabecera de Inicio usa `session.user.avatar` con el componente `UserAvatar`; si no hay avatar elegido o el id ya no existe en la lista, se mantiene la figura por sexo de siempre.
Fuera, con motivo: cambiar cómo se guarda o se elige (ya funciona); mostrar el avatar en otras pantallas (el menú de cuenta ya lo hace).

## Checklist
- [x] Test rojo: la cabecera de Inicio usa el avatar elegido y conserva el respaldo por sexo.
- [x] Implementación.
- [x] `rsc risk`, revisor fresco si tier ≥ 1, tests, tsc, build.
- [x] Navegador: con avatar elegido se ve el dibujo; sin avatar, la figura por sexo.

## Evidence
- Rojo por aserción: 2 fallos del contrato (sin lectura de `session.user.avatar` ni `UserAvatar`); luego verde.
- `npm test`: 1683 pasan, 0 fallan. `tsc --noEmit`: exit 0. `npm run build`: exit 0.
- `rsc risk`: tier 1. Revisor fresco (ronda 1, `inicio-avatar/avatar`): 0 blockers, 1 nit (L1 fixed: el contrato no fijaba qué rama del ternario es cuál; ahora fija `avatar && userAvatarById(avatar) ? <UserAvatar…> : <img…>`). Mutantes detectados: rama invertida y sin comprobar que el id exista. Comprobó además que `updateSession` valida y refresca el avatar en el token, así que cambiarlo en el perfil no deja el viejo en Inicio.
- Navegador (panel, servidor del worktree en :3004, sesión del usuario): la sesión trae `avatar: "beto"`; la cabecera de Inicio pinta `data-avatar="beto"` en 48×48 y ya no queda la figura `/avt.webp`.
- No verificado: la rama de respaldo (sin avatar elegido o con un id que ya no existe) en pantalla; cubierta por el contrato. Tampoco el cambio en caliente al elegir otro avatar en el perfil y volver a Inicio (lo garantiza `updateSession`, revisado en código).

## Next
Fusionar `inicio-avatar` en main local cuando la persona lo diga.
