---
author: Noeli
branch: mas-teclado
status: done
---
# Menú «Más» en móvil — el teclado ya no tapa los resultados al buscar

## Intent
En iOS y Android, al abrir «Más» y tocar «Buscar sección», sale el teclado y tapa la mitad inferior de la hoja: mientras escribes no se ven los resultados. En esos navegadores el teclado no reduce la página (solo el «viewport visual»), así que una hoja anclada abajo con `max-h-[90dvh]` queda por debajo del teclado.

## Scope
Dentro: mientras el teclado está abierto, el contenedor de la hoja ocupa solo el viewport visual (arriba del teclado) y la hoja se ancla a su borde inferior con una altura máxima de ese viewport; el buscador y varias filas de resultados quedan a la vista. Sin teclado, la hoja no cambia.
Fuera: otros modales con campos de texto (se revisarán aparte si pasa lo mismo), cambiar la meta `viewport` para todo el sitio (`interactive-widget` solo lo respeta Android y cambiaría todas las pantallas).

## Checklist
- [x] Función pura `keyboardBox(layoutHeight, visualViewport)`: devuelve la caja visible cuando el teclado ocupa ≥120 px, y nada sin teclado ni con zoom del usuario. Prueba: test.
- [x] La hoja usa la caja para el contenedor y la altura máxima, y la quita al cerrar el teclado. Prueba: contrato.
- [x] `npm test`, `tsc`, `build`, `rsc risk`, revisor, comprobación en navegador (viewport visual simulado).

## Evidence
- Rojo por aserción (3 tests de `keyboardBox`; el vigilante `watchKeyboardBox` y el contrato de la hoja), luego verde. `npm test`: 1726 pasan, 0 fallan. `tsc --noEmit`: exit 0. `eslint` sobre los 3 ficheros: sin avisos. `npm run build`: exit 0 con el código final. `rsc risk`: tier 1.
- Revisor fresco (ronda 1, `mas-teclado/hoja`): 0 blockers, 1 should-fix y 4 nits. L1 fixed (los tests no ejercitaban la suscripción: se extrajo `watchKeyboardBox` y se probó con un `visualViewport` falso, más los bordes de zoom y `offsetTop` negativo), L2 intentional (en horizontal con teclado casi no hay scrim: se prefiere ver resultados), L3 irrelevant (la regla de lint no salta; el estado se compara antes de guardarlo, solo re-renderiza si cambia la caja), L4 intentional (con zoom de pellizco no se toca nada), L5 irrelevant.
- Navegador (servidor del worktree en :3009, sesión del usuario, 375×812): con el menú abierto y el viewport visual simulado a 480 px (teclado de 332 px), el contenedor mide 480 px desde `top` 0, la hoja 480 px y 9 de 13 resultados de «c» quedan por encima del teclado. Al volver el viewport a 812 px, la hoja recupera su CSS (`maxHeight` vacío, contenedor de 812 px).
- NO verificado: un teclado real en iPhone o Android. La simulación cambia el valor de `visualViewport.height` y dispara `resize`; el navegador del panel no tiene teclado de pantalla. Hay que probarlo en el móvil.

## Next
Fusionar `mas-teclado` en main local si la persona lo dice y probarlo en un iPhone y un Android reales. Si en iOS el viewport visual se desplaza de otra forma, el ajuste es solo `keyboardBox`.
