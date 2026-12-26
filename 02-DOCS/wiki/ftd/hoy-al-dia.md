---
author: Noeli
branch: main
status: done
---
# «Hoy» sin pendientes: centrado, con icono y animación

## Intent
Con «Hoy» a dos tercios, «Estás al día» quedaba arriba a la izquierda de una tarjeta casi vacía. La dueña pidió verlo centrado y con un icono o animación.

## Scope
Dentro: el estado vacío de `TodayStrip`. Fuera: filas, errores, «Deshacer», otros estados vacíos.

## Checklist
- [x] Centrado en el alto y el ancho de la tarjeta, con icono — pantalla a 1440 y 390
- [x] Animación única, sin bucle, y quieta con movimiento reducido — CSS y pantalla
- [x] Pruebas, tipos y build

## Evidence
- Pantalla en `localhost:3000`: centrado a 1440 y a 390. La marca corre una vez (320ms) y termina sin recorte.
- Pruebas: 2464 pasan, 0 fallan. `tsc` y lint sin errores. `next build` correcto en una copia temporal, antes del último ajuste de clases.
- `rsc risk --base HEAD`: nivel 1. Un revisor: aprobado, con un detalle corregido (título de cita largo sin espacios).
- No ejecutado: movimiento reducido en pantalla (la regla está solo dentro de `no-preference`); título de cita largo en pantalla; auditoría de dependencias (no cambia ninguna).

## Next
Nada pendiente.
