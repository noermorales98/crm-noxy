---
author: Noeli
branch: main
status: done
---

# Formularios: crear, lista y constructor

## Intent
La dueña pidió mejorar el diálogo de crear formulario, la lista `/forms` y el constructor `/forms/:id`.

## Scope
- **Crear** (`app/forms/page.tsx`): diálogo propio (hoja inferior en móvil, centrado en escritorio, portal + `z-[80]`). Primero el nombre (con foco y ejemplo), luego la empresa (se elige sola si solo hay una); proyecto y descripción plegados. «Crear y editar» abre el constructor del formulario nuevo en vez de volver a la lista.
- **Lista**: en móvil cada fila es una línea de título y otra de datos (proyecto o empresa · campos · registrados) con un menú «⋯»; toda la fila abre el constructor. En escritorio, igual que antes con datos en una línea.
- **Constructor** (`app/forms/[id]/page.tsx`):
  - Cada campo se ve en una línea (pregunta, tipo, obligatorio); se abre uno a la vez al tocarlo. Un campo nuevo se abre solo.
  - Formulario vacío: botón «Nombre, correo y teléfono» para empezar (se guarda con Guardar).
  - Móvil y tableta: selector Campos / Vista previa en lugar de una columna larga.
  - Móvil: pestañas en una fila sin iconos («Ajustes» en vez de «Configuración»); pie fijo con copiar enlace, ver y «Guardar cambios»; se oculta la barra de navegación (`MobileBottomTabBar`).
  - Escritorio: el nombre del formulario ya no se corta (pestañas sin iconos y «Copiar link» solo icono por debajo de 1536px).
  - Tipos de campo en minúsculas de frase; «Placeholder» pasa a «Texto de ejemplo».
  - Ajustes y Variantes con menos relleno en el móvil.

## Checklist
- [x] 375px: el constructor de «Demo de Noxy CRM» (5 campos) cabe en una pantalla; antes medía 3252px.
- [x] 375px: abrir un campo muestra sus datos; «Vista previa» muestra el formulario.
- [x] 375px: los 5 formularios caben en la lista; el diálogo sale como hoja con el foco en Nombre.
- [x] 1280px: lista y constructor correctos; nombre completo en la barra.
- [x] `npm test` en verde.

## Evidence
Navegador a 375×812 y 1280×800. No se creó ni se guardó ningún formulario.

## Next
Nada pendiente.
