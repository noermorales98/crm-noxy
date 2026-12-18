---
author: claude
branch: agentes-avatar
status: in-progress
---

# Equipo de agentes del asistente y avatar de perfil

## Intent
Portar de English On (Desktop/crear-crm/english-on-crm) dos ideas: un equipo de 6 agentes, cada uno con su área y su figura, y el selector de avatar en Mi perfil.

## Scope
- Catálogo `src/lib/ai-agents.ts` (6 agentes) + figuras SVG + selector en la pantalla nueva del asistente. El agente elegido viaja en `/api/assistant/chat` y agrega su enfoque al prompt.
- Avatares: `src/lib/user-avatar.ts`, dibujo SVG, columna `User.avatar`, `PATCH /api/profile`, selector en Mi perfil, y avatar en el menú de cuenta.
- Fuera: no se cambian permisos ni herramientas de acción; el agente solo enfoca el tono y el tema.

## Checklist
- [x] Catálogo de agentes con pruebas — `node --test src/lib/ai-agents.test.ts`
- [x] Avatares con pruebas — `node --test src/lib/user-avatar.test.ts`
- [x] Columna `avatar` en esquema + `prisma/add_user_avatar.sql`
- [x] Sesión y menú de cuenta muestran el avatar
- [x] Selector de avatar en Mi perfil
- [x] Selector de agentes en el asistente y `agent` validado en el servidor
- [x] tsc y lint sin errores nuevos (los errores de `avatar` en `auth.ts` y `app/api/profile/route.ts` desaparecen al correr `prisma generate`; no se corrió para no tocar el cliente compartido)

- [x] Cada agente ve solo su área del CRM — `scopeCrmContext` en `src/lib/ai-agents.ts`, con pruebas
- [x] Diseño de English On: equipo en tarjetas, chat propio por agente (`/assistant/new?agente=…`), saludo y sugerencias
- [x] Animación de pensando con frases de espera; figuras animadas al pasar el cursor, sin borde negro

## Evidence
- `node --test src/lib/ai-agents.test.ts src/lib/user-avatar.test.ts`: 10 pruebas, 0 fallas.
- `tsc` y `eslint` sobre los archivos tocados: sin errores nuevos (los `any` marcados ya estaban).
- NO verificado en el navegador: el login necesita la columna `avatar` en la base, que no se aplicó.

- 18 dic: `node --test src/lib/ai-agents.test.ts`: 10 pruebas, 0 fallas (incluye el recorte por área: Sunny no ve deals, Tina solo docs).
- Navegador (localhost:3002): al pasar el cursor sobre Sunny, cara feliz, saludo, giro y escala 1.08, sin contorno ni borde. Al tocarla se abre `?agente=agenda` con «Hola, Noelí. Soy Sunny.», «Puedo ver: citas, contactos, tareas» y 3 sugerencias. Al tocar una, sale la carita pensando con puntos y frases que cambian («Déjame revisar la agenda…» → «Buscando tus citas…»), y luego la respuesta con datos de citas.
- Nota: Turbopack no recompilaba `app/globals.css` en el worktree; las animaciones viven en `src/styles/agents.css`, importado desde `AgentFace.tsx`.

## Next
Aplicar `prisma/add_user_avatar.sql` a la base antes de desplegar: sin la columna, el login falla.
