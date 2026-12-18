---
author: Noeli
branch: main
status: done
---
# Etiquetas de las cifras de Inicio (Q1)

## Intent
En la franja de cifras no hay icono, así que la etiqueta debe decir sola qué cuenta. «Activas», «En progreso», «Pendientes» y «Clientes activos» no lo dicen (este último parece el total de clientes y solo cuenta los de la Bóveda); «Follow-ups vencidos» mezcla idiomas.

## Scope
Dentro (solo textos, `src/lib/dashboardWidgets.tsx`): la etiqueta del `stat()`, la de la tarjeta (`KpiWidget`) y el nombre en el panel de widgets, siempre iguales (AC14 de la spec).
- Campañas activas · Proyectos en curso · Tareas pendientes · Clientes en Bóveda · Seguimientos vencidos.
- El widget de lista «Follow-ups vencidos» y su texto vacío, para no tener dos nombres.

Fuera: datos, lógica, otras pantallas (en `app/` y `src/` «follow-up vencido» solo sale en este archivo), el campo «Contenido → Pendientes» (es otro módulo).

## Checklist
- [x] Test rojo (por aserción) con las 5 etiquetas nuevas en `stat()`, tarjeta y panel.
- [x] Textos cambiados; test verde.
- [x] `rsc risk`, tests, tsc, build; revisor si tier ≥ 1.
- [x] Vista en Inicio (franja y panel de widgets).

## Evidence
- Rojo: `node --test src/lib/dashboard-stats-registry.test.ts` → 6 fallos por aserción (etiquetas viejas). Verde tras el cambio: 9/9. Un fallo inicial en el test de la lista era mío (el patrón cazaba `followUpDeals`); se acotó a «follow-up» con guion.
- `npm test`: 1571 pass / 0 fail. `tsc --noEmit`: 0. `npm run build`: exit 0.
- `rsc risk`: tier 1. Revisor fresco, ronda 1: R1 (should-fix: la aserción del nombre en el panel era débil en 3 cifras) → corregido anclando a la línea `label:` del panel; mutante (panel de campañas vuelto a «Activas») ahora falla 1 test, restaurado 9/9 → fixed (L290). R2 (nit: textos viejos en docs históricos y otros módulos, nada depende de ellos; buscar «follow-up» en el selector ya no encuentra el widget) → irrelevant (L291). No hubo segunda revisión: el arreglo fue solo de test y se probó con el mutante.
- Navegador (build en :3001, BD local): la franja muestra «Clientes en Bóveda» y «Proyectos en curso» (las otras tres cifras no están en el Inicio de esta cuenta). El panel de widgets lista «Campañas activas», «Proyectos en curso», «Tareas pendientes (KPI)», «Clientes en Bóveda», «Seguimientos vencidos (KPI)» y «(lista)»; ningún nombre viejo. Sin PATCH a dashboard-preferences.
- Seguridad: solo textos; no aplica.

## Next
Hecho. Siguiente de la lista: Q2 (línea base de eslint), ver `02-DOCS/wiki/pendientes-inicio.md`.
