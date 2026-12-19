---
author: Noeli
branch: inicio-harden
status: in-progress
---
# Inicio: harden del audit 14/20

## Intent
Tres huecos del audit: «Próximas citas» cuenta citas canceladas (P2-4); las pestañas de la tabla solo se reordenan arrastrando, con la ayuda de la librería en inglés y un botón dentro del asa (P2-5); el saludo usa una zona horaria fija en vez de la de la organización.

## Scope
- Dentro: `status != CANCELLED` en la lista y la cifra; botones izquierda/derecha, asa propia, instrucciones y anuncios en español para las pestañas; `timeZone` de la organización hasta `greetingFor`.
- Fuera: la zona de `summarizeWork` (código muerto, se borra en distill); la zona de otras pantallas.

## Checklist
- [x] T1 Citas canceladas fuera (contrato en rojo → verde).
- [x] T2 Pestañas: `moveId` (test unitario), botones, asa, textos (rojo → verde).
- [x] T3 Saludo con zona de la organización (test unitario con Asia/Tokyo + contrato).
- [ ] T4 Controles, revisor, navegador.

## Evidence
- Rojo por aserción → verde. `npm test` 1754/0, tsc 0, eslint limpio en lo tocado, build 0, `rsc risk` tier 1.

## Next
Revisor y navegador.
