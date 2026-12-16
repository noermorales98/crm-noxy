---
author: Noeli
branch: ui-controles-encabezado
status: done
---

# Ordenar y filtrar como un solo control

## Intent
En el encabezado de las listas (empezando por /forms), ordenar y filtrar eran dos iconos sueltos, sin borde, al lado de un botón principal sólido. Se veían como restos flotando, no como controles.

## Scope
- `src/components/PageControls.tsx`: ordenar y filtrar van juntos en una pieza con contorno fino y una línea divisoria (control segmentado), a la misma altura que el botón principal (44px en móvil, 36px en escritorio).
  - Móvil: solo iconos de 16px; un punto del color de acción marca que hay orden o filtro activo.
  - Escritorio: «Ordenar» (o el orden actual con su flecha) y «Filtros» con el número de filtros activos.
  - La esquina sigue el radio de botón de Apariencia (`--radius-button`): con «Redondo» la pieza es una píldora como el botón principal.
  - El contorno es un `ring` (no suma alto) y el foco es un anillo interior.
- Aplica a todas las pantallas que declaran orden o filtros.

## Checklist
- [x] 375px en /forms: pieza de 2 × 44px, misma altura y línea que «Crear» (44px).
- [x] Con un filtro activo aparece el punto en el icono de filtros.
- [x] 1280px: «Ordenar | Filtros 1» junto a «Crear formulario».
- [x] `npm test` en verde.

## Evidence
Servidor del worktree en el puerto 3001; el filtro de prueba solo cambia la vista y se quitó al recargar.

## Next
Unir la rama `ui-controles-encabezado` a main cuando la otra sesión termine.
