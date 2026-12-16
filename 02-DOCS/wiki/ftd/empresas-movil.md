---
author: Noeli
branch: main
status: done
---

# Empresas en el móvil

## Intent
Que /companies se lea y se use bien en el teléfono (`/impeccable adapt`). Antes, cada empresa ocupaba unos 240px y en una pantalla solo cabían dos y media.

## Scope
- `app/companies/page.tsx`: tarjeta móvil y diálogo de correo de envío (SMTP).
- `src/components/ui/ActionMenu.tsx`: opciones del menú «⋯» de 44px en táctil (36px desde 1024px). Afecta a todos los menús «⋯».
- Fuera: la tabla de escritorio (igual que antes).

## Checklist
- [x] Tarjeta compacta: icono, nombre, sector (hasta dos líneas, sin cortar), web y una línea «N contactos · correo de envío listo / sin correo de envío» (más «ocultos» si aplica).
- [x] Las acciones pasan al menú «⋯»: Editar empresa, Correo de envío, Ocultar/Mostrar contactos, Eliminar empresa. Se quitan el lápiz suelto, el botón «Configurar» y «0 · Ocultar contactos».
- [x] Diálogo de correo de envío: los campos hacen scroll y «Cancelar» / «Guardar configuración» quedan fijos abajo; Puerto con ancho fijo; «Probar conexión» en columna en el móvil.
- [x] El interruptor SSL se veía como un círculo de 44×44px (la regla de 44px del marco lo deformaba); vuelve a ser una píldora de 36×20px y su fila mide 44px.

## Evidence
- 375×812: empresas de 70–114px (antes ~240px); las 5 caben en una pantalla; sin desbordamiento; ningún control por debajo de 44px.
- Menú «⋯»: 4 opciones de 44px.
- Diálogo SMTP a 375px: pie fijo en 756–800px; sin scroll lateral; datos cargados (200 OK); interruptor 36×20px, fila de 44px.
- 1280×800: tabla con sus 5 columnas, sin desbordamiento.
- `npm test`: 1430 pasan, 0 fallan. `tsc` sin errores en los archivos tocados.

## Límites
- El interruptor de `ReportDialog` y el componente `Switch` no se revisaron.

## Next
Nada pendiente.
