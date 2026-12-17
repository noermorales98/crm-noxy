---
author: Noeli
branch: main
status: done
---

# Sidebar: un solo eje de iconos y filas que se tocan (skill sidebar-polish)

## Intent
Pulir el sidebar con la skill `sidebar-polish` (instalada con `npx skills add julianromli/ai-skills --skill sidebar-polish` en `.claude/skills/`). Medido antes: iconos en x=34 (lista), 28 (contraer), ~33 (buscador); campana de 44px junto a botones de 36; pastillas de 36px con 8px de hueco entre filas.

## Scope
- Tokens en `app/globals.css`: `--sb-pad` 14, `--sb-icon` 16, `--sb-gap` 10, `--sb-row` 36; derivados `--sb-inset` (10) y `--sb-spine` (32).
- Filas (`ROW` en `sidebar-parts.tsx`): padding `--sb-inset`; en escritorio miden 36px y se tocan (pastilla sin margen). En táctil siguen en 44px.
- Títulos de grupo: arrancan en el borde de la columna de iconos (+1px óptico).
- Cabecera y buscador con `--sb-pad`: contraer cae en el eje (32), la lupa en el eje derecho (239). Campana a 36px en escritorio.
- Acción «+» de Docs en el eje derecho (239).
- Riel contraído: `scrollbar-gutter: stable both-edges` para que la barra de scroll no saque los iconos del eje.
- Fuera: la tarjeta del pie (logo de 32px elegido por la dueña) no se mueve al eje.

## Checklist
- [x] Eje de iconos 32 en cabecera, buscador y filas — medido en el DOM.
- [x] Texto de filas y buscador en x=50 — medido.
- [x] Lado derecho: lupa y «+» de Docs en 239 — medido.
- [x] Filas de 36px que se tocan (`::before` top 0) — medido.
- [x] Riel: todos los controles en 31,5 (centro de 63px útiles) — medido con barra de scroll visible.
- [x] Móvil 375: sin desborde — medido.
- [x] `npm test`: 1442 pasan. `tsc` sin errores en los archivos tocados.

## Evidence
Navegador 1440×900, cuenta real. Antes: iconos 34/28/33, campana 44px, hueco de 8px entre filas. Después: todo en 32, texto en 50, eje derecho 239, filas de 36 contiguas.

## Next
- Decidir si la tarjeta del pie también se alinea al eje (exigiría un logo de 16px o quitar el borde de la tarjeta).
