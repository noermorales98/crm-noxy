---
author: Noeli
branch: inicio-edicion-i
status: done
---
# Inicio · edición: guardado, deshacer y burbuja, Lote I de la critique (F9, F10, F18)

## Intent
- F9: el estado de guardado es un texto pequeño que desaparece al pulsar «Listo», incluso si dio error. Un fallo se pierde sin que la persona se entere. Además, al salir de Inicio dentro de los 500 ms de espera, el guardado pendiente se cancela y se pierde el cambio.
- F10: «Quitar» un widget o pestaña no se puede deshacer, y los controles de la tarjeta tapan su título.
- F18: la burbuja del asistente (fija abajo a la derecha) tapa datos al llegar al final de la pantalla.

## Scope
Dentro:
- `dashboard-layout.ts`: `restoreAt(ids, id, index)` puro y probado (reinserta en su puesto, sin duplicar).
- `DashboardCustomizer.tsx`: el estado de guardado se ve también fuera del modo edición cuando es error, con «Reintentar»; aviso «Quitaste X» con «Deshacer» (8 s) que repone en su puesto; el guardado pendiente se envía al desmontar (`keepalive`) en vez de descartarse; margen inferior para que la burbuja no tape el final.
- `DashboardGrid.tsx`: en modo edición el contenido deja sitio arriba para los controles (no tapan el título).
Deshacer recuerda solo la última cosa quitada (decisión L7): quitar otra reemplaza el aviso.
Fuera, con motivo: deshacer de otros cambios (reordenar, añadir): el reordenado se rehace con los mismos controles y añadir tiene su propio «Quitar»; la pestaña de tablas usa el mismo aviso pero sus controles internos no se mueven (F8, F13–F17 van al pulido).

## Checklist
- [x] Tests rojos: `restoreAt` y contrato de `DashboardCustomizer`/`DashboardGrid`.
- [x] Implementación.
- [x] `rsc risk`, revisor fresco, tests, tsc, build.
- [x] Navegador: quitar → Deshacer repone en su puesto; error de guardado visible tras «Listo»; margen bajo la burbuja.

## Evidence
- Rojo por aserción: 7 fallos (`restoreAt` con stub y contrato de `DashboardCustomizer`/`DashboardGrid`), luego verde.
- `npm test`: 1673 pasan, 0 fallan. `tsc --noEmit`: exit 0. `npm run build`: exit 0.
- `rsc risk`: tier 1. Revisor fresco (ronda 1) para `inicio-edicion-i-lote-i/I`: 0 blockers, 5 should-fix y 1 nit corregidos (L1–L6 fixed): foco tras Deshacer/Reintentar, aviso al salir de edición, guardados solapados con orden, región viva siempre montada, tests débiles, quitar un id ausente.
- Mutantes que ahora fallan el contrato (todos detectados): quitar el guardado al desmontar, error solo en edición, quitar `pb-24`, quitar `offerUndo` en la rama de widgets, quitar el descarte de respuestas viejas, quitar `keepFocus` en Deshacer, quitar el borrado del aviso al salir de edición.
- Decisiones: L7 intentional (Deshacer solo recuerda la última cosa quitada). Aparcados: L8 (`keepalive` cubre el desmontaje de React, no cerrar la pestaña; no hay `pagehide`), L9 (`pt-12` cambia la altura de la tarjeta en edición; ver abajo). L10 irrelevant.
- Navegador (panel, localhost:3003, sesión del usuario):
  - Quitar «Clientes en Bóveda» → aviso «Quitaste «Clientes en Bóveda»» con «Deshacer». Visto.
  - Quitar «Pipeline activo» y pulsar «Deshacer» → el orden de los 8 widgets es idéntico antes y después. Medido por DOM.
  - Error de guardado: el servidor de verificación no tiene secreto de auth (`MissingSecret` en logs; ni main ni el worktree lo tienen en `.env.local`), así que `PATCH /api/dashboard-preferences` dio 401. Eso provocó el error real: «No se guardó tu cambio» + «Reintentar» visible, sigue visible tras pulsar «Listo», y el foco queda en la zona de estado.
  - Margen: `padding-bottom` del contenedor = 96 px; al final de la página queda espacio libre sobre la barra y la burbuja.
  - L9: los controles ya no tapan el título; la rejilla de cifras en edición se ve bien en escritorio y móvil (capturas). La altura distinta de las tarjetas en edición es esperada.
- No verificado: que un guardado correcto persista tras recargar (el servidor de verificación no autentica la API) y el guardado al cerrar la pestaña.

## Next
Fusionar `inicio-edicion-i` en main local cuando la persona lo diga. Después: F8, F13–F17, P3, `/impeccable polish`, repetir critique y audit.
