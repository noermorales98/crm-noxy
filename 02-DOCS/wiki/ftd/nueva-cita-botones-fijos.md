---
author: Noeli
branch: main
status: done
---

# «Nueva cita»: botones fijos abajo

## Intent
Que «Cancelar» y «Crear cita» (o «Guardar cambios» al editar) estén siempre a la vista, sin tener que bajar por el formulario.

## Scope
- `src/components/ManualAppointmentDialog.tsx`, el mismo diálogo en Citas, ficha del deal, de contacto y de cliente.
- Fuera: el estilo de los campos.

## Checklist
- [x] Los campos hacen scroll dentro del diálogo; el pie con los botones queda fijo abajo, con línea superior y margen de zona segura en el móvil.
- [x] El mensaje de error pasa al pie, encima de los botones, para que se vea aunque el formulario esté arriba.
- [x] «Cancelar» mide 44px en táctil (antes 40px).

## Evidence
- 375×812: el formulario hace scroll; «Cancelar» y «Crear cita» en 756–800px tanto arriba como al final del scroll, 44px de alto.
- 1280×720: diálogo de 36 a 684px; «Crear cita» fijo en 627–671px con los campos en scroll.
- `npm test`: 1430 pasan, 0 fallan. `tsc` sin errores en el archivo.

## Next
Nada pendiente.
