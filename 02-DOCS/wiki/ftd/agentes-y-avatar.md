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
- [x] Historial del sidebar con la figura del agente, en el eje de iconos (centro x=32, título x=50, medido)
- [x] Burbuja flotante = agente de cada pantalla (`agentForPath`), panel con cambio de agente, saludo «¡Hola!», mirada que sigue al cursor — probado en /pipeline (Luna) y cambiando a Sunny con respuesta real
- [x] Crítica impeccable (dos evaluaciones) y arreglos: F1 chat que se vaciaba tras la 1.ª respuesta (verificado), F2 rueda sobre «Nueva conversación» en móvil, F3 eje del sidebar, F5 hover de tarjeta, F5b parpadeo solo en caras vivas, F5c sin blur, F8 equipo arriba en móvil, F11/F12/F13 textos, F16 anillo de la cara

## Evidence
- `node --test src/lib/ai-agents.test.ts src/lib/user-avatar.test.ts`: 10 pruebas, 0 fallas.
- `tsc` y `eslint` sobre los archivos tocados: sin errores nuevos (los `any` marcados ya estaban).
- NO verificado en el navegador: el login necesita la columna `avatar` en la base, que no se aplicó.

- 18 dic: `node --test src/lib/ai-agents.test.ts`: 10 pruebas, 0 fallas (incluye el recorte por área: Sunny no ve deals, Tina solo docs).
- Navegador (localhost:3002): al pasar el cursor sobre Sunny, cara feliz, saludo, giro y escala 1.08, sin contorno ni borde. Al tocarla se abre `?agente=agenda` con «Hola, Noelí. Soy Sunny.», «Puedo ver: citas, contactos, tareas» y 3 sugerencias. Al tocar una, sale la carita pensando con puntos y frases que cambian («Déjame revisar la agenda…» → «Buscando tus citas…»), y luego la respuesta con datos de citas.
- Nota: Turbopack no recompilaba `app/globals.css` en el worktree; las animaciones viven en `src/styles/agents.css`, importado desde `AgentFace.tsx`.

- [x] F7: el agente de cada chat se guarda en la base (`AiConversation.agentId`, `prisma/add_conversation_agent.sql`). El código lo lee solo si el registro lo trae (`storedAgentId`/`canStoreAgent`, con prueba), así funciona antes y después del SQL; localStorage queda de respaldo para chats viejos. Verificado: `/api/assistant/conversations` responde 200 con `agentId: null` sin la columna
- [x] Paleta pastel pareja de agentes (Sunny mantequilla, Spike cielo, Luna lila) — sin Lima ni el lavanda del menú
- [x] Borrar un chat del historial pide confirmación en el popup de la app (`useConfirm`), no en la fila — probado abriendo y cancelando

- [x] Columnas aplicadas a la base remota (2026-12-17): `User.avatar` y `AiConversation.agentId` con `prisma db execute`, y `prisma generate`. Verificado: un chat con Penny guarda `agentId: "cotizaciones"`; `/api/profile` trae `avatar`
- [x] Sidebar «N hoy» de Citas cuenta solo las que aún no terminan (`endTime > now`) — verificado: la cita ya concluida de hoy dejó de contar

## Pendiente de la crítica (decidir con la dueña)
- F4: Lima pura como color de burbuja/botón de Sunny choca con DESIGN.md (Lima = urgente).
- F6: radios de 28px copiados de English On superan el tope de 24px de DESIGN.md; o se cambian o se registran como excepción.
- F10: enlazar registros mencionados en las respuestas (chips como en English On).
- F15: dos `aria-current="page"` a la vez (Asistente + chat activo).

## Next
Columnas ya aplicadas en la base. Falta: decidir F6, F10 y F15, y fusionar `agentes-avatar` en main cuando lo apruebe la dueña.
