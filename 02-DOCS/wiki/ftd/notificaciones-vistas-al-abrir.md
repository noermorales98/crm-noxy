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
- [ ] Probar en el navegador con sesión iniciada

## Evidencia
- `npm test`: 2139 pasan, 0 fallan. Sin errores de tipos en los archivos tocados.

## Siguiente paso
Iniciar sesión en localhost:3000, abrir un correo con aviso pendiente y ver que baja el contador de la campana.
