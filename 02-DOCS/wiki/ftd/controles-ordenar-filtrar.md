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

## Segunda pasada: mismo control en otras zonas
- **Acciones del encabezado** (`PageControls`): las acciones secundarias que declara cada pantalla (Correo: carpeta, actualizar, campañas; Calendario de contenido: clientes, sincronizar; Proyecto: editar asociaciones) se unen a la misma pieza que ordenar y filtrar. La acción principal (`active`, p. ej. Redactar) sigue sólida y aparte.
  - Como algunas acciones solo se ven en ciertos tamaños, se arma un grupo por cada combinación distinta (móvil < 640, tableta 640–1023, escritorio ≥ 1024) y cada uno se muestra solo en su tramo: así las esquinas y las divisiones siempre cuadran.
- **Pipeline**: el selector Lista/Tablero del móvil usa el mismo contorno y radio.
- **Filas de /forms en escritorio**: toda la fila abre el constructor; «N registrados» es un dato a la derecha (número grande, se abre al tocarlo); las acciones van en una pieza «Enlace | Código | ⋯» (Editar, Eliminar en el menú). Antes eran un botón con borde y cuatro iconos sueltos.

### Evidencia
- 1280px /forms: filas con dato y pieza de acciones.
- /emails angosto: un grupo visible (carpeta, actualizar, campañas) de 44px y «Redactar» aparte; el grupo de escritorio queda oculto.
- `npm test` en verde.

## Next
Unir la rama `ui-controles-encabezado` a main cuando la otra sesión termine.
