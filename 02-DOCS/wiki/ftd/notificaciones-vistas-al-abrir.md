# Notificaciones que se quitan al ver su contenido

## Intención
Si se abre un correo desde la bandeja, sin pulsar el aviso, la notificación seguía sin leer. Debe quedar leída al ver aquello de lo que avisa.

## Causa
El aviso de correo se guardaba sin decir de qué correo era (`entityId` vacío), y solo se marcaba al pulsarlo.

## Alcance
- El aviso de correo guarda el id del correo. Los antiguos se reconocen por asunto, remitente y momento (±1 minuto).
- Abrir, marcar como leído, archivar, mandar a spam o eliminar un correo marca su aviso. Vale en Correos y en la bandeja de un proyecto.
- Entrar en la página a la que lleva un aviso (deal, contacto, resumen diario, Social Hub) también lo marca. Ver solo la bandeja no marca los correos.
- Si un aviso de página llega estando ya en ella, sigue pendiente hasta volver a entrar.
- El aviso emergente se cierra si su contenido ya se vio, y no aparece si ya estaba leído.
- Fuera: marcar de golpe los avisos antiguos de correos ya leídos; se quitan al reabrir el correo o con «Leer todas».

## Tareas
- [x] Reglas en `src/lib/notification-seen.ts` con pruebas
- [x] Servidor: `/api/emails/[id]` y `email-sync.ts`
- [x] Pantalla: contexto de notificaciones, Correos y bandeja de proyecto
- [x] Probar en el navegador con sesión iniciada

## Evidencia
- `npm test`: 2139 pasan, 0 fallan. `tsc --noEmit`: sin errores. `npm run build`: compila.
- Servidor: archivar baja el contador (4 → 3); marcar como no leído no lo toca. Sin sesión responde 401 y con un correo inexistente 404.
- Navegador, base local (2026-12-24), contador de la campana: 7 → 6 al abrir un correo recién sincronizado (con otro de igual asunto que siguió pendiente) → 5 al abrir uno con aviso antiguo sin id → 4 al entrar en `/settings/digest`. Campana y servidor coinciden en cada paso.
- Sin probar en pantalla: los botones de archivar, spam y eliminar (spam y eliminar tampoco en el servidor), la bandeja de un proyecto y el cierre del aviso emergente.

## Siguiente paso
Desplegar cuando se pida (push a `main`).
