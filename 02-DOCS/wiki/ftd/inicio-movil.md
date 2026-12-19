---
author: Noeli
branch: inicio-movil
status: done
---
# Inicio — lote móvil de la critique (F1, F4, F15, F16, F17, F22)

## Intent
La tercera critique de Inicio (27/40) halló que lo que queda roto está sobre todo en móvil: el panel «Agregar al dashboard» queda bajo las barras, los títulos de «Hoy» se cortan donde difieren y el detalle tiene un cierre de 32 px.

## Scope
Dentro: F1 (capa del panel), F4 (título de «Hoy» en dos líneas en móvil), F17 (cierre de 44 px y acciones fijas al pie del detalle). F15, F16 y F22 se miden primero en pantalla: el código ya tiene arreglos previos (fila única de controles, `line-clamp-2` en el titular, enlace de la cifra que cubre la celda con `::after`); solo se tocan si el defecto es real.
Fuera: F2 y F3 (decisión de diseño de «Hoy», lote siguiente), F5–F14, F18–F21.

## Checklist
- [x] F1: el panel va por encima de las barras móviles (z mayor que 55). Prueba: contrato de capas.
- [x] F4: el título de las filas de «Hoy» pasa a dos líneas en móvil y el «cuándo» no le roba ancho. Prueba: contrato.
- [x] F17: «Cerrar detalle» de 44 px y acciones del detalle fijas al pie. Prueba: contrato.
- [x] F15, F16, F22: medidos en pantalla a 375 px; arreglados si son reales, descartados con la medida si no.
- [x] `npm test`, `tsc --noEmit`, `npm run build`, `rsc risk`, revisor fresco, comprobación en navegador móvil.

## Evidence
- Rojo por aserción: 3 contratos (F1, F4, F17) y luego 1 más (F15); después, verde. El test de F1 compara contra el z-index real de las barras móviles, no contra un número escrito a mano.
- `npm test`: 1697 pasan, 0 fallan. `tsc --noEmit`: exit 0. `npm run build`: exit 0 con el código final. `rsc risk`: tier 1.
- Mutantes del contrato, todos detectados: detalle a z-50, picker a z-40, `flex-col` quitado de la fila de «Hoy».
- Revisor fresco (ronda 1, `inicio-movil/movil`): 0 blockers, 1 should-fix y 4 nits. L1 fixed (el detalle también iba bajo las barras: ahora z-[60]), L2 fixed (comentario), L3 intentional (sin asa en menos de 640 px; Subir/Bajar siguen), L4 intentional (cabecera algo más alta por el cierre de 44 px), L5 fixed (test más estricto).
- Navegador (servidor del worktree en :3005, sesión del usuario, 375 px):
  - F1: en el centro de «Cerrar» del panel cae el propio botón (antes, la barra superior).
  - F4: los títulos de «Hoy» hacen hasta 2 líneas y ninguno queda recortado (antes, 10 truncados entre «Hoy» y Agenda).
  - F15: antes los 4 botones sumaban 176 px en una tarjeta de 163 y el segundo desbordaba hasta el borde de pantalla; ahora son 3 botones y todos caben a 8 px del borde de la tarjeta (6 de 6 tarjetas).
  - F17: «Cerrar detalle» mide 44×44 y el pie de acciones queda fijo al fondo con el cuerpo desplazable.
- Descartados con medida: F16 (el titular ya se parte en 2 líneas sin cortarse a 375 px, `line-clamp-2` de un lote anterior) y F22 (las 6 celdas de cifras miden 168×90–134 px y el enlace las cubre enteras con `::after`; los 15×30 px eran el rectángulo del enlace, no el área táctil).
- No verificado: el detalle sobre las barras en un iPhone con notch real (solo emulación de 375×812); el arrastre con ratón en una ventana estrecha de escritorio.

## Next
Fusionar `inicio-movil` en main local si la persona lo dice. Después, el lote «Hoy» (F3, F2): incluir los eventos del día y una acción para el contenido atrasado.
