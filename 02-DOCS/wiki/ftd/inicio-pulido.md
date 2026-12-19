---
author: Noeli
branch: inicio-pulido
status: done
---
# Inicio · pulido final (P3 #21–#25 del audit)

## Intent
Último pase de `/impeccable polish` sobre Inicio: contrastar en vivo los P3 que quedaban abiertos y arreglar los que son defectos reales.

## Evidencia de partida (navegador, 2026-12-18, servidor de main)
- #18, #19: cubiertos por los lotes H y G (franja de cifras, títulos en 375 px).
- #20: `EmptyState` muerto, borrado (F16).
- #21 `shortDate`/`fmtMoney` duplicados: no son el mismo comportamiento; `fmtMoney` ya no existe en `dashboardWidgets` (contrato de monedas) y los `shortDate` de otras pantallas tienen formato y zona distintos. Sin cambio.
- #24 avatar 500 px sin `sizes`: el fichero pesa 11 KB, ya lleva `width`/`height` y es un `<img>` sin `srcset` (`sizes` no aplica). Sin cambio.
- #23 `DetailDialog`: no necesita portal (medido: el contenedor cubre el viewport y ningún ancestro crea contexto de posición), pero con el detalle abierto el fondo SÍ se desplaza (`main.scrollTop` pasó de 0 a 191 al hacer scroll sobre el diálogo). Defecto real.
- #25 pestañas: `hover:text-text-secondary` sobre `text-text-secondary` no cambia nada, y `tab.count(data)` se calcula dos veces. Defecto real.
- #22 controles a mano: los dos enlaces de acción del detalle repiten a mano las clases del `Button` del sistema.

## Scope
Dentro:
- `useScrollLock` (nuevo, en `ui`): bloquea el desplazamiento de los contenedores con scroll mientras el detalle está abierto y lo restaura al cerrar, con contador para bloqueos solapados y sin pisar `overflow-x`/`overflow-y` inline. La lógica es pura y testeada. Solo lo usa `DetailDialog`.
- Pestañas: hover con efecto (`hover:text-text-primary`) y `count` una sola vez.
- `DetailDialog`: los enlaces «Abrir…» y externo usan `buttonClass`.
Fuera, con motivo: aplicar el bloqueo a todos los modales (`useDialog` lo usan muchos; se propone aparte); F15 y F17 (decisión de diseño).

## Checklist
- [x] Tests rojos: contrato de `DetailDialog`/`useScrollLock`/pestañas.
- [x] Implementación.
- [x] `rsc risk`, revisor fresco, tests, tsc, build.
- [x] Navegador: con el detalle abierto el fondo no se desplaza y al cerrar se restaura.

## Evidence
- Rojo por aserción: 4 fallos del contrato (hook sin implementar, botones a mano, hover y contador de pestañas); luego, tras la revisión, 4 de comportamiento del hook (recorrido, bloqueo/restauración, bloqueos solapados), también primero en rojo con stubs.
- `npm test`: 1690 pasan, 0 fallan. `tsc --noEmit`: exit 0. `npm run build`: exit 0 (dos veces).
- `rsc risk`: tier 1. Revisor fresco (ronda 1, `inicio-pulido/pulido`): 0 blockers, 5 nits. L1 fixed (guarda y restaura `overflow-x`/`overflow-y` por separado), L2 fixed (contador compartido por elemento: solo el último en cerrar libera), L3 fixed (JSX re-indentado), L4 fixed (el hook se probó ejecutándolo: `scrollContainers`, `lockElement` y `unlockElement` son puros y tienen tests de comportamiento), L5 parked (no bloquea `html`/`body`; hoy el CRM scrollea en `main`).
- Mutantes del hook, todos detectados: sin contador, filtro invertido, sin restaurar `overflow-y`, saltar el nodo de partida, limpieza sin desbloquear, empezar en `ref.current`.
- Navegador (panel, servidor del worktree en :3003, sesión del usuario): antes, con el detalle abierto, `main.scrollTop` pasaba de 0 a 191 al hacer rueda sobre el diálogo; después se queda en 0, `main` queda con `overflow: hidden; scrollbar-gutter: stable` mientras está abierto y, al cerrar con Escape, el estilo inline vuelve a vacío y `overflow` a `auto`.
- Cambio visual esperado de #22: los enlaces del detalle usan la variante del sistema (el secundario pierde el borde y pasa al fondo `surface-sidebar`); el alto táctil en móvil pasa de 40 a 44 px.
- No verificado: el hover de las pestañas con el ratón (cubierto por contrato de código fuente) y bloqueos anidados reales (cubiertos por tests del contador, no por un caso en pantalla).

## Next
Fusionar `inicio-pulido` en main local cuando la persona lo diga. Después: repetir critique y audit sobre Inicio; decidir F15 y F17.
