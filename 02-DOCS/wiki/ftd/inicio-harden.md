---
author: Noeli
branch: inicio-harden
status: done
merged: 2026-12-19
merged_by: Noeli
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
- [x] T4 Controles, revisor, navegador.

## Evidence
- Rojo por aserción → verde. `npm test` 1756/0, tsc 0, eslint limpio en lo tocado, build 0, `rsc risk` tier 1.
- Revisor: 0 blockers, 2 should-fix. (1) citas canceladas también en el resumen diario (`digest.ts`) → corregido; en `ai-context.ts` NO se filtra a propósito: la IA recibe el `status` y lo nombra. (2) zona inválida de la organización podía romper Inicio → pasa por `notifyTimeZone` (cae a America/Cancun), con test.
- Navegador (375 px, servidor del worktree): en «Personalizar», con 2 pestañas añadidas, los botones izquierda/derecha las reordenan (44×44, sin desbordamiento horizontal) y el anuncio dice ««Últimos contactos» movido a la posición 2 de 2.»; asa y «Quitar» son controles hermanos.
- NO verificado: arrastre real con ratón o táctil, lector de pantalla real, guardado (PATCH 401 en el servidor del worktree), foco tras mover con teclado.
- Aviso: /appointments cuenta solo CONFIRMED y con `endTime` futuro; el dashboard excluye solo CANCELLED y usa `startTime`. Diferencia previa, no tocada.

## Next
Fusionado en main el 2026-12-19 (0cbcdfb).
