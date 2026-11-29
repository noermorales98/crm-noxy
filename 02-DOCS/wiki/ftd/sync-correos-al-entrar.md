# Sincronizar correos al entrar al CRM

## Intención
`/api/cron/fetch-emails` agotó el Active CPU de Vercel Hobby. Los crons corren menos veces (se configuran en cron-job.org) y el CRM sincroniza al entrar, máximo cada 15 minutos.

## Alcance
- `syncEmails()` compartido, incremental (STATUS → UIDs y sobres → cuerpo solo de lo nuevo), con bloqueo y marca de tiempo por cuenta (`Company`).
- `POST /api/sync/emails` con sesión; el cron exige `CRON_SECRET`.
- Disparo desde el layout raíz y al volver a la pestaña; se quita el auto-sync de 5 minutos.
- Granola: lo nunca guardado va primero; 3 borradores de seguimiento por corrida.
- Fuera: la programación de los crons. `process-emails` no cambia (envía la cola de campañas, no depende de `fetch-emails`).

## Tareas
- [x] Reglas, esquema, SQL y `syncEmails()`
- [x] Rutas cron, `/api/sync/emails` e IMAP
- [x] Frontend: disparo, «Sincronizando…» y «Actualizar»
- [x] Granola: acumulación y borradores
- [x] Aplicar `prisma/sql/email-sync-state.up.sql`
- [ ] Probar con IMAP real y en el navegador

## Evidencia
- `npm test`: 703 pasan, 0 fallan. Se ajustó el tope de llamadas de una prueba de Granola (8 → 20 páginas).
- `tsc --noEmit`: sin errores nuevos (los que quedan ya estaban). `npm run build`: compila.
- Simulación de `syncEmails()` con base en memoria e IMAP falso: 12 escenarios (primera vez, menos de 15 min, sin nuevos, un nuevo, 2 min del botón, bloqueo, concurrencia, reset sin cuerpos, fallo IMAP).
- SQL aplicado en la base remota (2026-11-29): las 3 columnas existen y Prisma las consulta.
- Antes del commit: 703 pruebas, build correcto, sin errores de tipos nuevos; lint en archivos tocados de 24 a 22 errores.
- Sin verificar: servidor IMAP real y navegador (push a `main` pedido así).

## Siguiente paso
Desplegar y probar con una cuenta de correo real.
