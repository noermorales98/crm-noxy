---
author: Noeli
branch: inicio-google
status: in-progress
---
# Inicio: Google ya no frena la carga (audit P2-2)

## Intent
Inicio espera hasta 4 s a Google Calendar en cada carga, dos veces (eventos de «Hoy» y «Agenda de Google»), y en cada visita vuelve a pedir lo mismo. Si Google va lento, Inicio va lento.

## Scope
- Dentro: caché en memoria con tiempo de vida corto (60 s), una sola petición en vuelo por clave, y devolver el dato anterior (aunque haya caducado) si Google tarda más del límite, mientras la petición sigue y refresca la caché. Usarla en `googleEvents` (today-data) y en `googleCalendar` (dashboardData). Límite de espera 4 s → 2,5 s.
- Fuera: la cascada preferencia → datos (depende de qué widgets elige el usuario; no se puede solapar sin cambiar el modelo), fusionar las dos consultas a Google, streaming con Suspense, caché compartida entre instancias (Vercel: cada instancia tiene la suya).

## Checklist
- [ ] T1 `createTimedCache` (módulo puro) con tests: dato fresco sin llamar, una sola petición en vuelo, dato viejo al agotar el tiempo, `null` sin dato previo, error con dato viejo, error sin dato se propaga, tope de entradas.
- [ ] T2 `today-data` y `dashboardData` la usan; la agenda filtra lo ya terminado (la caché puede traer una ventana más antigua). Test de contrato.
- [ ] T3 Controles: `npm test`, tsc, build, `rsc risk`, revisor.

## Evidence

## Next
T1.
