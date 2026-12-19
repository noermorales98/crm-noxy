---
author: Noeli
branch: inicio-personalizar
status: done
---
# Inicio — «Personalizar» solo con icono en móvil

## Intent
En móvil el botón «Personalizar» (141 px) compite con el saludo en la cabecera (critique F16). La persona pidió que no ocupe el espacio: solo el icono en móvil.

## Scope
Dentro: «Personalizar» se ve como un botón de icono de 44×44 px por debajo de 640 px, con su nombre accesible intacto (texto solo para lectores de pantalla). «Listo», al editar, conserva su texto: es la salida del modo edición y un icono suelto sería ambiguo.
Fuera: esconder el botón (se decidió antes que «Personalizar» esté disponible en móvil), cambios en escritorio.

## Checklist
- [x] Por debajo de 640 px «Personalizar» pierde el texto visible y mide 44 px de ancho; el texto queda para lectores. Prueba: contrato.
- [x] «Listo» y escritorio no cambian. Prueba: contrato.
- [x] `npm test`, `tsc`, `build`, `rsc risk`, revisor, comprobación en navegador a 375 px.

## Evidence
- Rojo por aserción (contrato `#8`), luego verde. `npm test`: 1713 pasan, 0 fallan. `tsc --noEmit`: exit 0. `npm run build`: exit 0. `rsc risk`: tier 1.
- Revisor fresco (ronda 1, `inicio-personalizar/icono`): 0 blockers, 4 nits. L1 fixed (el contrato solo leía texto: lo cubre la medida en navegador de abajo), L2 false (medido: al alternar con «Listo» el titular mantiene sus 2 líneas, 55 px de alto), L3 intentional (icono sin etiqueta visible: es lo pedido; el nombre accesible sigue siendo «Personalizar»), L4 irrelevant (nombre cambiante más `aria-pressed` ya era así).
- Navegador (servidor del worktree en :3007, sesión del usuario, 375 px): «Personalizar» mide 44×44 con `padding-left` 0, el icono queda centrado (desvío 0 px), el nombre accesible es «Personalizar» y el texto visible ocupa 1×1 px (solo lectores). El titular pasa de 177 px (con el botón de 141 px) a 222 px y sigue en 2 líneas. En edición, «Listo» mide 89×44 con su texto; al salir vuelve a 44×44.
- No verificado: escritorio (no cambia: las clases son `max-sm:`) ni iPhone real.

## Next
Fusionar `inicio-personalizar` en main local si la persona lo dice; después, repetir el audit de Inicio.
