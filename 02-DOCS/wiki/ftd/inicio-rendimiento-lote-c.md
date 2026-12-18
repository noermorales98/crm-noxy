---
author: Noeli
branch: main
status: done
---
# Inicio · rendimiento, Lote C del audit (#5, #9, #10, #12)

## Intent
Inicio trae filas enteras para sumarlas en memoria, espera a Google Calendar sin límite de tiempo y repite las mismas consultas dentro de una misma carga. Se arregla lo que no cambia lo que el usuario ve.

## Scope
Dentro:
- **#5** `src/lib/dashboardData.ts`: sumas y conteos que hoy traen todas las filas (`pipelineValue`, `pipelineByCurrency`, `revenueThisMonth`, `pendingPaymentsValue`, `dealsByStage`) pasan a `aggregate`/`groupBy` en la base de datos. Mismo resultado, sin transferir filas. Helper puro `moneyByCurrency` probado.
- **#9** Google Calendar: `withTimeout` (puro, probado) de 4 s. Si no responde, el widget dice que no respondió en vez de quedarse la página esperando o mostrar «sin eventos».
- **#10** `React.cache` sobre `organizationTimeZone` y `getActiveClientsWithCurrentPayment`: una consulta por carga en vez de 5 y 3.
- **#12** `EmailSyncContext` y `KbContext`: sin permiso `mail` no se sincroniza el correo al abrir el CRM, y sin `kb` no se pide `/api/kb`. Fuera: los `router.refresh` repartidos por la app (son por componente y recargan la página actual; se tratan caso a caso).

Fuera, con motivo: `followUpDeals` (el widget usa `.length` como cifra, un límite la falsearía: necesita un conteo aparte) y `greetingSummary` (el saludo cuenta fechas por zona horaria con todas las tareas abiertas; cambiar su forma toca `dashboard-greeting`). Ambos quedan anotados para decidir.

## Checklist
- [x] Tests rojos (moneyByCurrency, withTimeout, contrato de fuentes).
- [x] Helpers puros en verde.
- [x] #5, #9, #10 cableados; contrato en verde.
- [x] #12 evaluado: arreglado o descartado con motivo.
- [x] `rsc risk`, revisor fresco, tests, tsc.
- [x] Comprobado en el navegador: los números de Inicio no cambian; calendario con tiempo límite.
- [x] Build ejecutado con permiso del usuario (se paró su `next dev`, se hizo el build y se volvió a arrancar).

## Evidence
- Rojo por aserción: 9 fallos (with-timeout, money-sum, contrato) y 2 en #12. Verde: `npm test` 1612 pass / 0 fail; `tsc` 0.
- Equivalencia contra la BD local (código viejo vs nuevo, mismas consultas): pipelineValue, pipelineByCurrency (MXN 68000, USD 1550), dealsByStage (13 etapas) y pagos idénticos. Los pagos de la BD local están vacíos, así que ahí la comparación es trivial.
- `rsc risk`: tier 1. Revisor fresco, ronda 1, sin blockers: F1 moneda con mayúsculas distintas se fusionaría (intentional, L307); F2 orden de suma Float (irrelevant, L308); F3 contrato laxo (fixed, L309, comprobado con un mutante: quitar el filtro de organización ahora falla); F4 (irrelevant, L310).
- Navegador (tu `next dev` en :3000, sesión OWNER): Inicio carga, barra lateral y «Hoy» presentes, «Deals por etapa» con cifras ($68K en Cotizado); `/api/kb` y `POST /api/sync/emails` siguen llamándose con permiso. La sesión del cliente trae `role` y 9 permisos.
- `npm run build`: exit 0 sobre el código commiteado (505e8f1).
- No verificado: el caso sin permiso (no hay usuario sin permisos) y el tiempo límite de Google Calendar en vivo; ambos solo por test de contrato / pruebas unitarias del helper.
- Fuera, con motivo: `followUpDeals` (la cifra es `.length`) y `greetingSummary` (necesita todas las tareas abiertas por zona horaria); cambiar su forma exige un conteo aparte.

## Next
Hecho. Siguiente: Lote D (monedas, necesita decisión de cómo mostrarlas), ver `02-DOCS/wiki/pendientes-inicio.md`.
