---
author: Noeli
branch: inicio-colores
status: in-progress
---
# Inicio · colores que siguen el tema, Lote E del audit (#13)

## Intent
Los widgets de Inicio llevan unos 50 colores escritos a mano (hex en puntos, iconos y fondos de cifras) y las insignias de las pestañas usan `green-50/700` de Tailwind. En modo oscuro solo cambia el fondo de los iconos de cifras: los puntos, las insignias y los colores de estado (`success`, `danger`, `warning`) siguen con sus valores de modo claro y quedan con poco contraste sobre fondo oscuro.

## Scope
Dentro:
- `app/globals.css`: tonos semánticos nombrados (`--color-tone-indigo|violet|orange|red|green|blue` con su `-soft`) y un bloque `html[data-crm-scheme="dark"]` que los aclara. En ese mismo bloque, `success`, `danger`, `warning` (y sus `-soft`) pasan a versiones legibles en oscuro: eso afecta a cualquier pantalla que ya use esos tokens y es una mejora de contraste, no un cambio de diseño en claro.
- `src/lib/dashboardWidgets.tsx` y `dashboardTabs.tsx`: ningún hex literal; cifras y puntos usan los tonos. Las insignias usan `success`, `warning` y el tono azul.
- Los valores en modo claro se conservan (mismos colores que hoy), para no cambiar el aspecto actual.

Fuera, con motivo: el color de las citas (`appointmentType.color`, dato del usuario); `dashboard/EmptyState.tsx` (código muerto, P3 #20, va al pulido); el tema oscuro de otras pantallas más allá de los tokens de estado.

## Checklist
- [ ] Tests rojos (hex, tokens en el CSS, contraste en los temas claros y oscuros).
- [ ] Tokens y bloque oscuro en `globals.css`; contraste en verde.
- [ ] Widgets y pestañas sin hex; contrato en verde.
- [ ] `rsc risk`, revisor fresco, tests, tsc, build.
- [ ] Navegador: claro y oscuro, cifras, puntos e insignias legibles.

## Evidence
(pendiente)

## Next
Escribir los tests rojos.
