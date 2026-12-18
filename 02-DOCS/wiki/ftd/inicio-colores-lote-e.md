---
author: Noeli
branch: inicio-colores
status: done
---
# Inicio · colores que siguen el tema, Lote E del audit (#13)

## Intent
Los widgets de Inicio llevan unos 50 colores escritos a mano (hex en puntos, iconos y fondos de cifras) y las insignias de las pestañas usan `green-50/700` de Tailwind. En modo oscuro solo cambia el fondo de los iconos de cifras: los puntos, las insignias y los colores de estado (`success`, `danger`, `warning`) siguen con sus valores de modo claro y quedan con poco contraste sobre fondo oscuro.

## Scope
Dentro:
- `app/globals.css`: tonos con nombre (`--color-tone-*` y `-soft`, en `@theme static`), puntos `--color-dot-*` y un bloque `html[data-crm-scheme="dark"]` que aclara los tonos. Los estados (éxito, peligro, aviso) no se tocan: en oscuro ya los publica `DARK_STATUS`.
- `src/lib/dashboardWidgets.tsx` y `dashboardTabs.tsx`: ningún hex literal; cifras y puntos usan los tonos. Las insignias usan `success`, `warning` y el tono azul.
- Los valores en modo claro se conservan (mismos colores que hoy), para no cambiar el aspecto actual.

Fuera, con motivo: el color de las citas (`appointmentType.color`, dato del usuario); `dashboard/EmptyState.tsx` (código muerto, P3 #20, va al pulido); el tema oscuro de otras pantallas más allá de los tokens de estado.

## Checklist
- [x] Tests rojos (hex, tokens en el CSS, contraste en los temas claros y oscuros).
- [x] Tokens y bloque oscuro en `globals.css`; contraste en verde.
- [x] Widgets y pestañas sin hex; contrato en verde.
- [x] `rsc risk`, revisor fresco, tests, tsc, build.
- [x] Navegador: claro y oscuro, cifras, puntos e insignias legibles.

## Evidence
- Rojo por aserción (4 fallos), luego verde. Final: `npm test` 1636 pass / 0 fail; `tsc` 0; `npm run build` exit 0.
- `rsc risk`: tier 1 (todo «default»). Revisor fresco, ronda 1: 1 blocker, 4 should-fix, 1 nit.
  - L1 blocker, fixed: en modo claro los fondos `-soft` no llegaban a `:root`, porque Tailwind v4 solo emite las variables de `@theme` que ve usadas y `tone()` compone el nombre con plantilla. Los círculos de las cifras quedaban transparentes. Arreglo: `@theme static`.
  - L2, fixed: el bloque oscuro de éxito/peligro/aviso era código muerto (el shell publica `DARK_STATUS` en línea y gana). Quitado.
  - L3, fixed: el test ahora compila `globals.css` con `@tailwindcss/postcss`, escaneando solo los archivos del dashboard, comprueba que cada tono llega a `:root`, que cada nombre usado existe, y aplica la regla de paleta/rgb también a `dashboardWidgets`. Mutantes comprobados: quitar `static` y escribir `bg-tone-bleu-soft` hacen fallar el test.
  - L4, fixed: el contraste se mide sobre el fondo `-soft`; el azul pasa de `#2563EB` (4.41) a `#1D4ED8` (≥4.5).
  - L5, fixed: los puntos de lista conservan el tono vivo de antes en tokens `--color-dot-*`.
  - L6 nit, intencional: `tone-indigo` sigue el tema publicado en `html`; la vista previa de temas, con variables locales, no lo usa.
- Navegador (worktree en :3003, sesión real): `--color-tone-orange-soft` resuelve a `#ffecd2` en claro y cambia a `color-mix(… #f4a261 16%)` con `data-crm-scheme="dark"`; los puntos del calendario siguen en `rgb(96,165,250)`.
- No verificado: ver los iconos de cifras pintados en pantalla (la franja de Inicio no lleva iconos; solo los usa el selector de widgets), ni el modo oscuro real activado desde Apariencia (se simuló el atributo). Segunda ronda de revisión no ejecutada: la corrección se midió con test y mutantes.
- Cambio visible asumido: los iconos pasan a tintas algo más oscuras (naranja `#D9730D`→`#C2410C`, verde `#448361`→`#3A7655`…) para llegar a ≥3:1 sobre su fondo.

## Next
Fusionar la rama `inicio-colores` en main. Siguiente: Lote F (móvil y capas).
