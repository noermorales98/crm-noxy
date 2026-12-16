---
author: Noeli
branch: main
status: done
---

# Clientes (sub-cuentas): alta en diálogo y tarjetas compactas

## Intent
El formulario «Crear cliente» aparecía metido en el encabezado de /clientes y se veía mal. La dueña pidió llevarlo a un lugar propio y mejorar la pantalla.

## Scope
- `src/components/AgencyNewClient.tsx`: botón «+ Nuevo cliente» («+ Nuevo» en móvil) que abre un diálogo propio: título, una línea que explica qué se crea, campo con ejemplo, Cancelar / Crear cliente. En móvil es una hoja desde abajo por encima de la navegación; en escritorio, centrado. Se monta con portal en el body y usa `z-[80]` para quedar fuera de la regla que vuelve pantalla completa los diálogos en móvil (es corto a propósito). Misma llamada a `/api/organizations`.
- `app/clientes/page.tsx`: en móvil las cuatro cifras de cada tarjeta van en una fila con etiquetas cortas (Deals, Ganados, Vencidas, Cobros); el nombre completo queda para el lector de pantalla. Desde 640px, igual que antes.

## Checklist
- [x] 375px: el encabezado muestra «+ Nuevo»; el diálogo sale como hoja inferior con fondo oscurecido; el foco entra al campo.
- [x] 375px: tarjetas más bajas, tres clientes a la vista en lugar de dos.
- [x] 1280px: diálogo centrado de 448px; Escape lo cierra.

## Evidence
- Navegador a 375×812 y 1280×800. No se creó ningún cliente.
- `npm test`: 1430 pasan.

## Next
Nada pendiente.
