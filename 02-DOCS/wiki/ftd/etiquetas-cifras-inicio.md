---
author: Noeli
branch: main
status: in-progress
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
- [ ] Test rojo (por aserción) con las 5 etiquetas nuevas en `stat()`, tarjeta y panel.
- [ ] Textos cambiados; test verde.
- [ ] `rsc risk`, tests, tsc, build; revisor si tier ≥ 1.
- [ ] Vista en Inicio (franja y panel de widgets).

## Evidence
(pendiente)

## Next
Escribir el test rojo.
