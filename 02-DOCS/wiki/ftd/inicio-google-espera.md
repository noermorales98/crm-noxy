---
author: Noeli
branch: inicio-google
status: done
merged: 2026-12-19
merged_by: Noeli
---
# Inicio: Google ya no frena la carga (audit P2-2)

## Intent
Inicio espera hasta 4 s a Google Calendar en cada carga, dos veces (eventos de «Hoy» y «Agenda de Google»), y en cada visita vuelve a pedir lo mismo. Si Google va lento, Inicio va lento.

## Scope
- Dentro: caché en memoria con tiempo de vida corto (60 s), una sola petición en vuelo por clave, y devolver el dato anterior (aunque haya caducado, hasta 10 min) si Google tarda más del límite, mientras la petición sigue y refresca la caché. Un fallo de Google no se guarda como «sin eventos». Se invalida al crear, editar o borrar eventos desde el CRM. Usarla en `googleEvents` (today-data) y en `googleCalendar` (dashboardData). Límite de espera 4 s → 2,5 s.
- Fuera: la cascada preferencia → datos (depende de qué widgets elige el usuario; no se puede solapar sin cambiar el modelo), fusionar las dos consultas a Google, streaming con Suspense, caché compartida entre instancias (Vercel: cada instancia tiene la suya).

## Checklist
- [x] T1 `createTimedCache` (módulo puro) con tests: dato fresco sin llamar, una sola petición en vuelo, dato viejo al agotar el tiempo, `null` sin dato previo, error con dato viejo, error sin dato se propaga, tope de entradas.
- [x] T2 `today-data` y `dashboardData` la usan; la agenda filtra lo ya terminado (la caché puede traer una ventana más antigua). Test de contrato.
- [x] T3 Controles: `npm test`, tsc, build, `rsc risk`, revisor.

## Evidence
- Rojo por aserción → verde en cada ronda. `npm test` 1748/0, tsc 0, eslint limpio en los archivos tocados, build 0 (también tras el último arreglo). Tests de la caché repetidos 3 veces sin intermitencias.
- `rsc risk` tier 1. Revisor ronda 1: 0 blockers, 3 should-fix (fallo cacheado como «sin eventos», eventos de día completo por el huso del servidor, dato anterior sin edad máxima) y nits (invalidación al crear/borrar) → corregidos. Ronda 2 sobre el diff nuevo: 0 blockers, 1 should-fix (editar una pieza ya sincronizada no invalidaba) → corregido con test.
- Navegador (servidor del worktree): 4 cargas seguidas de Inicio: 262, 63, 62 y 60 ms; «Agenda de Google» y «Hoy» presentes, sin aviso de «no disponible».
- NO verificado: medición antes/después con Google lento real (no se simuló latencia); comportamiento en Vercel (la caché es por instancia; la petición «en segundo plano» puede congelarse al cerrar la respuesta); `invalidate` usa coincidencia por subcadena (seguro con ids cuid de longitud fija).
- No hecho (fuera de alcance): la cascada preferencia → datos y fusionar las dos consultas a Google.

## Next
Fusionado en main el 2026-12-19 (d1ea6cd).
