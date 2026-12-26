---
author: Noeli
branch: inicio-nitido
status: done
merged: 2026-12-26
merged_by: Noeli
---
# Inicio: tema Nítido, widgets en columnas, iconos y gráficos

## Intent
La dueña tomó una captura de referencia y pidió su paleta como tema, un «Hoy» que no ocupe todo el ancho, y los iconos y gráficos que faltan.
Origen: crítica de Inicio 26/40 (2026-12-26, hallazgos F1, F2, F3, F4, F5, F6, F10, F13, F14). Alcance aprobado por ella: «Todo el boceto. Tema, reparto, iconos y gráficos con datos ya cargados; sin tendencias».

## Scope
Dentro: tema `noxy-crisp` («Nítido»); «Hoy» a 2/3 con el primer widget de la vista a 1/3 desde `xl`; iconos en cifras, títulos y filas; gráficos con datos ya cargados.
Fuera: tendencias, consultas nuevas, cambios de base de datos, filtrar «Hoy» por vista, los widgets y el orden guardados de cada persona, activar el tema por ella.

## Checklist
- [ ] Tema Nítido (claro y oscuro) — prueba de contraste AA y azul conservado en oscuro
- [ ] «Hoy» + acompañante; el resto en filas de 2 o 3 sin huecos — pruebas de `dashboard-layout`
- [ ] Iconos en cifras (lectura y edición), títulos y filas de «Hoy» — contrato y pantalla
- [ ] Gráficos: etapas con su medida dicha, semana por día, mensualidades, ganadas y perdidas — pruebas puras y pantalla
- [ ] DESIGN.md enmendado
- [ ] Pruebas, tipos, build, `rsc risk` y revisión

## Evidence
Base: 2453 pruebas pasan, 0 fallan, 23 omitidas.

## Next
Fusionado en main el 2026-12-26 (0885be64).
