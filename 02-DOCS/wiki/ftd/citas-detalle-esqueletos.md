---
author: Noeli
branch: main
status: done
---
# Esqueletos de carga en el detalle de la cita

## Intent
Mientras carga la cita, la página mostraba tres filas genéricas. La nota y los pasos mostraban solo «Cargando…». La dueña pidió una animación de esqueleto en toda la página.

## Scope
- **Dentro:**
  - la cabecera;
  - las tres columnas (datos, nota y pasos) mientras carga la cita;
  - la nota y los pasos cuando la cita ya cargó y ellos no.
- **Fuera:**
  - las otras páginas;
  - el componente `Skeleton` genérico, que no se toca.

## Checklist
- [x] `AppointmentDetailSkeleton.tsx` con la cabecera, las tres columnas, la nota y las filas de pasos, en la forma real (rejilla idéntica). Prueba: navegador a 1440.
- [x] Pulso `motion-safe:animate-pulse`, de 2 s. Prueba: estilo calculado `animation-name: pulse`.
- [x] Accesible: un `role="status"` con texto oculto, y las formas con `aria-hidden`.
- [x] La carga parcial (cita lista, pasos pendientes) muestra filas esqueleto dentro de la tarjeta real. Prueba: navegador con la API retrasada.
- [x] Móvil 375: la barra dice «‹ Cita», no hay desbordamiento y las columnas van apiladas. Prueba: navegador.

## Evidence
- Para ver los estados de carga, retrasé `fetch` 60 s en la pestaña de pruebas y navegué con `router.push`.
- npm test: ver el commit.

## Next
Nada pendiente.
- **Revisor de nivel 1:** aprobado, con 4 nits.
  - Aplicados:
    - Sin región `status` vacía.
    - `aria-live="polite"`, como en `Skeleton`.
  - Aceptados sin cambio:
    - El orden en móvil no conoce `upcoming` al cargar, así que puede haber un salto menor en citas pasadas.
    - El ancho de los botones de la cabecera es aproximado.
