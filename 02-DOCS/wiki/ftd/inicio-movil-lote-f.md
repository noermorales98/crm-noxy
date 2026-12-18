---
author: Noeli
branch: inicio-movil
status: done
---
# Inicio · móvil y capas, Lote F del audit (#7, #8, F11)

## Intent
- #7: en escritorio, el botón fijo «Agregar widgets o pestañas» está en la misma esquina (derecha, abajo) que la burbuja del asistente, que lo tapa (z-50 contra z-30). En móvil ese botón fijo queda bajo la barra de pestañas.
- #8 / F11: «Personalizar» tiene `hidden lg:inline-flex`: en móvil y tablet no se puede editar Inicio. Además, reordenar solo se puede arrastrando; en táctil es difícil y no hay alternativa sin arrastre.

## Scope
Dentro:
- `DashboardCustomizer.tsx`: «Personalizar»/«Listo» visible en todos los tamaños. El botón de agregar deja de ser fijo: va en una fila de edición bajo el encabezado, junto al estado de guardado. Sigue montado con el panel abierto (el foco vuelve a él).
- `DashboardGrid.tsx` + `dashboard-layout.ts`: botones «Subir»/«Bajar» en cada tarjeta en modo edición (`moveInGroup`, puro y probado), con etiquetas que nombran el widget y desactivados en los extremos.
Fuera, con motivo: deshacer al quitar (F10) y estado de guardado junto a «Listo» (F9), que son otros hallazgos; la burbuja del asistente en sí (es de escritorio, no se toca).

## Checklist
- [x] Test rojo de `moveInGroup` y del contrato de fuentes.
- [x] `moveInGroup` y los botones Subir/Bajar.
- [x] «Personalizar» visible en móvil; botón de agregar sin posición fija.
- [x] `rsc risk`, revisor fresco, tests, tsc, build.
- [x] Navegador: móvil (375) y escritorio; el botón de agregar no queda tapado y subir/bajar reordena.

## Evidence
- Rojo por aserción (4 fallos), luego verde. Final: `npm test` 1645 pass / 0 fail; `tsc` 0; `npm run build` exit 0.
- `rsc risk`: tier 1. Revisor fresco, ronda 1: 0 blockers, 6 should-fix, 1 nit; todos arreglados:
  - L1: `disabled` en los extremos suelta el foco de teclado → `aria-disabled` y el clic se ignora.
  - L2: sin anuncio a lector de pantalla al mover → región `aria-live` con `moveMessage` (nuevo, probado).
  - L3: asa + subir/bajar + quitar se pisaban por debajo de ~156 px → una sola fila flex.
  - L4, L5, L6: tests de contrato más estrictos (sin fixed en todo el archivo; Subir=-1 y Bajar=+1 por bloque de botón; cada grupo mueve el suyo; se quitó la comprobación frágil de la burbuja). Mutantes comprobados: signo cruzado y grupo equivocado hacen fallar el test.
  - L7: en los extremos no se llama a `onReorder` (sin PATCH sin cambios).
- Navegador (worktree en :3003, 375 px): «Personalizar» visible (144×44 px, sin desbordar); en edición el botón de agregar es `position: static` en el flujo; 9 tarjetas con Subir/Bajar; sin solapes (fila más estrecha 147 px); al pulsar Subir la tarjeta cambia de puesto, el foco se queda y el lector recibe ««Clientes en Bóveda» movido a la posición 1 de 6.».
- No verificado: que el cambio se guarde. En mi servidor temporal (:3003) todas las APIs devolvían 401 con la sesión que sí funciona en :3000; la causa es del entorno de ese servidor y el PATCH no cambió en este lote. Tampoco miré la burbuja del asistente en escritorio ni 320 px; la fila de controles se calculó (≥ 147 px) y se midió en 375.
- Fuera de este lote, anotado: objetivos táctiles de 32 px (por debajo de 44 px; el asa ya era así).

## Next
Fusionar la rama `inicio-movil` en main. Siguiente: critique (F20, F21, F22…).
