---
author: Noeli
branch: inicio-optimize
status: in-progress
---
# Inicio: lote optimize del audit 14/20

## Intent
Dos hallazgos P2 del audit: la consulta de seguimientos vencidos no tiene límite (trae todas las filas para mostrar 5 y contar) y `@hello-pangea/dnd` viaja en el JS inicial de Inicio aunque solo se usa al pulsar «Personalizar».

## Scope
- Dentro: el árbol de Docs del sidebar también se carga dinámico (el sidebar está en todas las páginas y era quien metía dnd en el JS inicial); `followUpDeals` con `take` y un conteo propio (`followUpCount`) para la cifra; separar la vista de edición (grid y pestañas) en componentes cargados con `next/dynamic` solo al editar.
- Fuera: la cascada SSR y las esperas de 4 s a Google (P2-2), el render extra de `DashboardCustomizer` (P3), medir el bundle de producción.

## Checklist
- [x] T1 `followUpDeals` limitado y `followUpCount` aparte; la cifra y la lista usan cada una el suyo. Prueba: test de contrato en rojo → verde.
- [x] T2 El código de arrastre vive en módulos de edición cargados con `next/dynamic`; las vistas no importan la librería. Prueba: test de contrato en rojo → verde.
- [x] T3 (Docs sin probar en navegador) Controles: `npm test`, tsc, build, `rsc risk`, revisor, navegador (ver y editar siguen funcionando).

## Evidence
- Rojo por aserción (3 y luego 4 tests de contrato) → verde. `npm test` 1732/0, tsc 0, eslint limpio en los archivos tocados, build 0.
- `rsc risk` tier 1. Revisor: 0 blockers; should-fix (marcador al cargar el chunk, fallo de red) → marcador `loading` y precarga en reposo con `catch`; nits (desempate `id`, archivos nuevos en el contrato de rediseño, igualdad del `where`, indentación) corregidos.
- Navegador: Inicio carga sin descargar dnd en los primeros 2,5 s; «Personalizar» muestra Cifras, 9 botones «Subir» y «Listo», sin error.
- NO verificado: `/kb` (el servidor del worktree pide login), arrastre real, bundle de producción medido, lista de seguimientos con más de 10 vencidos.

## Next
Fusionar en main cuando el usuario lo diga; probar Docs y el arrastre a mano.
