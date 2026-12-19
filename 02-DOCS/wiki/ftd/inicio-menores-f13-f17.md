---
author: Noeli
branch: inicio-menores-f13
status: done
---
# Inicio · menores de la critique: F13, F14, F16 (y F15, F17 aparcados)

## Intent
Cerrar los hallazgos P3 que son mecánicos: un nombre en inglés/jerga en las cifras (F13), el botón «Personalizar» hecho a mano (F14) y un componente muerto (F16).

## Scope
Dentro:
- F13: «Follow-ups vencidos» ya se llama «Seguimientos vencidos» (arreglado antes); queda «MRR clientes» → «Ingreso recurrente» en la cifra y en su tarjeta. El nombre del widget en el selector («Ingreso recurrente mensual (MRR)») no cambia.
- F14: «Personalizar»/«Listo» usa `<Button variant="secondary">`, con `aria-pressed`, el mismo icono y el mismo `onClick`.
- F16: borrar `src/components/dashboard/EmptyState.tsx` (0 importaciones; todos usan el de `ui`).
Fuera, con motivo:
- F15 (acción en línea por tipo en los widgets de lista): hay que decidir qué acción corresponde a cada tipo (contenido, citas, deals, pagos); no es un retoque.
- F17 (contexto de qué cuenta cada cifra): requiere escribir una definición por cada cifra del registro y decidir dónde se muestra (un `title` no existe en táctil); se propone aparte.

## Checklist
- [x] Tests rojos: nombre «Ingreso recurrente», `<Button variant="secondary">` en «Personalizar», `EmptyState.tsx` borrado.
- [x] Implementación.
- [x] `rsc risk`, revisor fresco si tier ≥ 1, tests, tsc, build.
- [x] Navegador: no verificado (ver Evidence).

## Evidence
- Rojo por aserción: 3 fallos (nombre «Ingreso recurrente», `<Button variant="secondary">` en «Personalizar», `EmptyState.tsx` existente); luego verde. El contrato `#8` de `mobile-layers-contract.test.ts` se reescribió primero (rojo) y después se cambió el código.
- `npm test`: 1681 pasan, 0 fallan. `tsc --noEmit`: exit 0. `npm run build`: exit 0.
- `rsc risk`: tier 1. Revisor fresco (ronda 1, `inicio-menores-f13/F13`): 0 blockers, 1 nit (L1 irrelevant: un registro histórico de lint cita el fichero borrado; ningún código lo lee). Comprobó con grep que nadie importa el `EmptyState` borrado (el de `ui` es otro fichero) y que `Button` conserva 44/40 px de alto, foco y `aria-pressed`.
- Cambio visual esperado de F14: el botón pierde el borde y pasa del fondo `surface-elevated` al `surface-sidebar` de la variante secundaria.
- Aparcados: F15 (qué acción en línea corresponde a cada tipo de fila: contenido, citas, deals, pagos) y F17 (definir qué cuenta cada cifra y dónde mostrarlo: un `title` no existe en táctil). Ambos piden decisión de diseño; se proponen aparte.
- No verificado en navegador: ni el aspecto del botón «Personalizar» ni la etiqueta nueva de la cifra; cubierto por contratos de código fuente.

## Next
Fusionar `inicio-menores-f13` en main local cuando la persona lo diga. Después: decidir F15 y F17, los P3 restantes, `/impeccable polish`, repetir critique y audit.
