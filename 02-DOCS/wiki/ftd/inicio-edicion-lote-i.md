---
author: Noeli
branch: inicio-edicion-i
status: in-progress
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
Fuera, con motivo: deshacer de otros cambios (reordenar, añadir): el reordenado se rehace con los mismos controles y añadir tiene su propio «Quitar»; la pestaña de tablas usa el mismo aviso pero sus controles internos no se mueven (F8, F13–F17 van al pulido).

## Checklist
- [ ] Tests rojos: `restoreAt` y contrato de `DashboardCustomizer`/`DashboardGrid`.
- [ ] Implementación.
- [ ] `rsc risk`, revisor fresco, tests, tsc, build.
- [ ] Navegador: quitar → Deshacer repone en su puesto; error de guardado visible tras «Listo»; margen bajo la burbuja.

## Evidence
(pendiente)

## Next
Escribir los tests rojos.
