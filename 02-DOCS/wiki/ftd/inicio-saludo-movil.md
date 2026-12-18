# Inicio: el saludo se cortaba en el móvil

## Intent
En algunos móviles, la línea «Tienes N pendientes…» del saludo de Inicio salía cortada.

## Causa
`PageHeader` limita el subtítulo a dos líneas en el móvil (`line-clamp-2`). El saludo de Inicio trae dos frases (fecha y pendientes); la fecha ya ocupaba dos líneas en pantallas estrechas y la frase de pendientes se partía a la mitad.

## Arreglo
- `PageHeader` acepta `fullSubtitleOnMobile`: muestra el subtítulo entero en el móvil.
- Inicio (`DashboardCustomizer`) lo usa. Las demás pantallas siguen igual (dos líneas).

## Evidencia
- [x] 320 px: subtítulo entero (72px, sin recorte), las dos frases visibles.
- [x] 390 px: sin recorte.
- [x] 1280 px: sin cambios (una línea por frase).
- [x] `tsc` sin errores; 1467 tests pasan.
