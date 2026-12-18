# Pendientes tras «Hoy» en Inicio

Creada: 2026-12-18. Se avanza paso a paso, en este orden. Al terminar un paso se marca `[x]` y se anota la prueba que lo demuestra.
Origen: cola de decisiones de [inicio-hoy](sdd/progress/inicio-hoy.md), [critique 27/40](../../.impeccable/critique/2026-12-18T19-00-00Z__app-page-tsx.md) y el audit 13/20.

## 1. Fallos y decisiones de la cola
- [x] **Q3 · Fechas de tareas un día antes** en la barra lateral, la pantalla de Tareas y las tareas de proyecto (también la vista pública). Hecho 2026-12-18, verificado en navegador con la BD local. Detalle: [ftd/tareas-fecha-sin-desfase](ftd/tareas-fecha-sin-desfase.md).
- [x] **Q1 · Renombrar etiquetas de cifras**: Campañas activas, Proyectos en curso, Tareas pendientes, Clientes en Bóveda, Seguimientos vencidos. Hecho 2026-12-18. Detalle: [ftd/etiquetas-cifras-inicio](ftd/etiquetas-cifras-inicio.md).
- [x] **Q2 · Línea base de eslint** en la constitución: 572 → 621 errores (v1.0.2, 2026-12-18). Aprobado por ti. Aparte, la de tsc (52) también está desfasada: se mide 0. Pendiente de tu decisión.

## 2. Arreglos técnicos del audit (13/20)
- [ ] Repasar los hallazgos del audit que siguen abiertos y arreglarlos con FTD.

## 3. Lo que queda de la critique (27/40)
- [ ] F20 · Con 6 cifras la franja deja media fila vacía.
- [ ] F21 · Demasiado rojo en «Hoy».
- [ ] F22 · Columna de acciones de «Hoy» desalineada.
- [ ] F24 · En móvil los títulos se cortan.
- [ ] F4 · Cifras de dinero en USD fijo.
- [ ] F11 · No se puede personalizar Inicio en móvil.
- [ ] F23 · Sin total ni «Ver todo» en «Hoy».
- [ ] F27 · Sin «Reintentar» si falla la carga.
- [ ] Resto P2/P3 (F8, F9, F10, F18 y menores): revisar al final de la tanda.

## 4. Cierre
- [ ] `/impeccable polish` sobre Inicio.
- [ ] Repetir critique y audit y anotar las notas nuevas aquí.

## 5. Tuyo (no lo hago yo)
- [ ] Push de `main` a GitHub (despliega en Vercel; incluye lo de otras sesiones).

## 6. Menores
- [ ] Registro del día: `02-DOCS/raw/worklog/2026-12-18-inicio-hoy.md`.
- [ ] La BD local es una copia del 2026-12-18; repetir la copia si hacen falta datos frescos.
