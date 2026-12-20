---
author: Noeli
branch: main
status: done
---
# Correo: menú de carpeta centrado, «Redactar» flotante y chip del tema oscuro

## Intent
Tres peticiones de la dueña (2026-12-20): (1) el menú de carpetas de Correo, al pulsar el icono de la barra en móvil, debe salir centrado; (2) en /emails «Redactar» es un botón circular negro flotante abajo a la derecha; (3) en tema oscuro el chip lima «Pendiente» deslumbra y su texto salía blanco: debe usar el mismo verde de las barras de «Deals por etapa» y texto oscuro.

## Scope
- En: `PageControls` (menú centrado por debajo de 1024 px y acción `floating`), `HeaderContext` (`floating`), `app/emails/page.tsx`, `crm-themes.ts` (resalte oscuro), `Chip.tsx` (texto obsidiana).
- Fuera: el menú de «Ordenar» y «Filtrar» (siguen anclados); la burbuja de Sunny (no coincide: solo ≥ 1024 px).

## Checklist
- [x] Menú de acciones centrado en pantalla con `fixed` y `top` calculado al abrir (`src/lib/menu-placement.ts`), cerrado al hacer scroll o cambiar de tamaño. Prueba: `menu-placement.test.ts`.
- [x] «Redactar» flotante: negro (`bg-brand-obsidian`), 56 px, `right-4`, sobre la barra inferior; solo < 1024 px; en portal; invisible e inerte (no desmontado) con un diálogo modal abierto; oculto al leer un correo. Prueba: `page-controls-floating-contract.test.ts`.
- [x] Tema oscuro: `highlight` = `#10B981` (el verde de las barras), chip `hot` con `text-brand-obsidian` (DESIGN.md: «Lima, siempre con Obsidiana»). Contraste obsidiana/verde 7,7:1. Prueba: `crm-themes.test.ts`.

## Evidence
- Navegador (antes de que la dueña pidiera no seguir verificando): menú centrado con desfase 0 px a 390 px, cierra al elegir y al hacer scroll; botón a 16 px del borde y 88 px del fondo en 390 y 768, oculto con `display: none` en 1280 (la barra lateral conserva «Redactar»); con el redactor abierto el botón no se pinta encima; chip en oscuro `rgb(16,185,129)` con texto `rgb(11,11,24)`.
- Tras el último ajuste (mantener el botón montado con el diálogo abierto, y el color) no se repitió la verificación visual del botón: solo pruebas de contrato.
- Botón flotante en oscuro (petición posterior): blanco con icono negro, con `bg-text-primary text-surface-app` (sigue al tema; contraste icono/botón ≥ 4,5 probado en los 18 temas claros y oscuros). Sombra = overlay de DESIGN.md.
- Segundo revisor: Approved; notas menores aplicadas (anillo de foco con `ring-offset-surface-app`, comentarios). Queda fuera de alcance, anterior a este cambio: `editorial.css:162` pinta lima fijo con `color: var(--text)`, que sería casi blanco si el modo oscuro llegara a esa vista.
- Revisor de contexto limpio (primero): hallazgo medio (foco perdido al cerrar el redactor) corregido; dos bajos aceptados: el observer sobre `body` y el cierre del menú con cualquier scroll.

## Next
Nada pendiente. Sin push (la dueña lo pedirá).
